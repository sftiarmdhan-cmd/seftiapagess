
            {

                /* ---------- isi koin langsung di sini: QRIS pageitna (create-payment + qris-manual) ---------- */
                const TUK = 'pageitna.tu'
                  , COIN_PACKS = [{
                    coins: 10,
                    price: 10000
                }, {
                    coins: 25,
                    price: 23000
                }, {
                    coins: 50,
                    price: 44000,
                    tag: 'Populer'
                }, {
                    coins: 100,
                    price: 85000
                }, {
                    coins: 200,
                    price: 160000,
                    tag: 'Paling hemat'
                }];
                let TU = null;
                try {
                    TU = JSON.parse(localStorage.getItem(TUK) || 'null')
                } catch (e) {}
                function tuSave() {
                    try {
                        TU ? localStorage.setItem(TUK, JSON.stringify(TU)) : localStorage.removeItem(TUK)
                    } catch (e) {}
                }
                const rpx = n => 'Rp' + Math.round(n).toLocaleString('id-ID');
                let qrLib = null;
                const loadQR = () => qrLib || (qrLib = new Promise( (ok, no) => {
                    if (window.qrcode)
                        return ok(window.qrcode);
                    const sc = document.createElement('script');
                    sc.src = '/qrcode.js';
                    sc.onload = () => ok(window.qrcode);
                    sc.onerror = () => {
                        qrLib = null;
                        no(new Error('qr'))
                    }
                    ;
                    document.head.append(sc)
                }
                ));
                async function qrURL(str) {
                    const q = (await loadQR())(0, 'M');
                    q.addData(str);
                    q.make();
                    const n = q.getModuleCount()
                      , cs = 8
                      , m = 2
                      , c = document.createElement('canvas');
                    c.width = c.height = (n + m * 2) * cs;
                    const g = c.getContext('2d');
                    g.fillStyle = '#fff';
                    g.fillRect(0, 0, c.width, c.height);
                    g.fillStyle = '#000';
                    for (let r = 0; r < n; r++)
                        for (let k = 0; k < n; k++)
                            if (q.isDark(r, k))
                                g.fillRect((k + m) * cs, (r + m) * cs, cs, cs);
                    return c.toDataURL('image/png')
                }
                async function fnCall(name, body) {
                    const at = await sbTok();
                    if (!at)
                        throw Object.assign(new Error(t('proRelog')), {
                            auth: 1
                        });
                    let r;
                    try {
                        r = await fetch(`${SBU}/functions/v1/${name}`, {
                            method: 'POST',
                            headers: {
                                apikey: SBK,
                                Authorization: 'Bearer ' + at,
                                'Content-Type': 'application/json'
                            },
                            body: JSON.stringify(body)
                        })
                    } catch (e) {
                        throw new Error(t('proNet'))
                    }
                    const j = await r.json().catch( () => ({}));
                    if (!r.ok || j.error)
                        throw new Error(j.error || ('HTTP ' + r.status));
                    return j
                }
                async function tuCreate(coins) {
                    if (PRO.busy)
                        return;
                    PRO.busy = true;
                    toast(t('tuMaking'));
                    try {
                        const j = await fnCall('create-payment', {
                            kind: 'topup',
                            coins,
                            method: 'qris',
                            site: PG_URL
                        });
                        const pay = j.pay || {};
                        if (!pay.qr_string)
                            throw new Error(t('tuFail'));
                        TU = {
                            ref: j.ref,
                            coins: j.coins,
                            amount: pay.amount || j.total,
                            exp: pay.expires_at || Date.now() + 864e5,
                            qr: pay.qr_string,
                            claimed: false,
                            proof: false,
                            st: 'wait'
                        };
                        tuSave();
                        nav.stack = [...nav.stack.filter(x => x.p !== 'protopup' && x.p !== 'probill'), {
                            p: 'probill'
                        }];
                        render('push')
                    } catch (e) {
                        toast(e.message || t('tuFail'))
                    } finally {
                        PRO.busy = false
                    }
                }
                async function tuClaim() {
                    if (!TU)
                        return;
                    try {
                        await fnCall('qris-manual', {
                            action: 'claim',
                            ref: TU.ref
                        });
                        TU.claimed = true;
                        tuSave();
                        toast(t('tuClaimed'));
                        render()
                    } catch (e) {
                        toast(e.message)
                    }
                }
                function tuProof() {
                    if (!TU)
                        return;
                    pickFile(async fl => {
                        try {
                            const r = await readImg(fl, 1400);
                            toast(t('tuSending'));
                            await fnCall('qris-manual', {
                                action: 'proof',
                                ref: TU.ref,
                                img: r.src
                            });
                            TU.claimed = true;
                            TU.proof = true;
                            tuSave();
                            toast(t('tuProofOk'));
                            render()
                        } catch (e) {
                            toast(e.message || t('tBadPhoto'))
                        }
                    }
                    )
                }
                async function tuCheck(quiet) {
                    if (!TU)
                        return;
                    try {
                        const at = await sbTok();
                        if (!at)
                            return;
                        const r = await fetch(`${SBU}/rest/v1/topups?ref=eq.${encodeURIComponent(TU.ref)}&select=status`, {
                            headers: {
                                apikey: SBK,
                                Authorization: 'Bearer ' + at
                            }
                        });
                        const a = await r.json();
                        const st = a && a[0] && a[0].status;
                        if (st === 'paid') {
                            const c = TU.coins;
                            TU = null;
                            tuSave();
                            await proRefresh();
                            toast(t('tuPaid', c));
                            if (nav.stack.at(-1)?.p === 'probill') {
                                nav.stack.pop();
                                render('pop')
                            }
                            return
                        }
                        if (st && st !== 'wait') {
                            TU.st = st;
                            tuSave();
                            if (!quiet)
                                toast(t('tuBad'));
                            render();
                            return
                        }
                        if (!quiet)
                            toast(t(TU.claimed ? 'tuWaitConf' : 'tuWaitPay'))
                    } catch (e) {
                        if (!quiet)
                            toast(t('proNet'))
                    }
                }
                async function tuSaveQR() {
                    if (!TU)
                        return;
                    try {
                        const u = await qrURL(TU.qr)
                          , b = await (await fetch(u)).blob()
                          , nm = `QRIS pageitna ${TU.ref}.png`
                          , f = new File([b],nm,{
                            type: 'image/png'
                        });
                        if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({
                            files: [f]
                        })) {
                            try {
                                await navigator.share({
                                    files: [f]
                                });
                                return
                            } catch (e) {
                                if (e && e.name === 'AbortError')
                                    return
                            }
                        }
                        const a = document.createElement('a');
                        a.href = u;
                        a.download = nm;
                        document.body.append(a);
                        a.click();
                        a.remove()
                    } catch (e) {
                        toast(t('tuFail'))
                    }
                }
                function tuPacksHTML(nb) {
                    const need = PACKS.find(k => !PRO.st || PRO.st.coins < k.c);
                    return `${nb(t('tuTitle'))}<div class="sc grp"><p class="sec">${t('tuChoose')}</p><div class="g">${COIN_PACKS.map(k => `<button class="row" data-act="tubuy" data-c="${k.coins}"><span class="rb"><span class="rc"><span class="nm">${k.coins} ${t('proCoins')}${k.tag ? ` <i class="ptag">${esc(k.tag)}</i>` : ''}</span><span class="pv">${esc(t('tuFits', k.coins))}</span></span><span class="pcoin">${rpx(k.price)}</span></span></button>`).join('')}</div><p class="foot">${t('tuFoot')}</p></div>`
                }
                function tuBillHTML(nb) {
                    if (!TU)
                        return `${nb(t('tuTitle'))}<div class="sc grp"><p class="foot">${t('tuNone')}</p></div>`;
                    const late = TU.st === 'wait' && !TU.claimed && Date.now() > TU.exp
                      , bad = TU.st !== 'wait' || late;
                    const when = new Intl.DateTimeFormat('id-ID',{
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit'
                    }).format(new Date(TU.exp));
                    setTimeout(async () => {
                        const im = curPage && curPage.querySelector('[data-tuqr]');
                        if (im && !im.src) {
                            try {
                                im.src = await qrURL(TU.qr)
                            } catch (e) {}
                        }
                    }
                    , 0);
                    return `${nb(t('tuTitle'))}<div class="sc grp tu-bill"><p class="tu-lbl">${t('tuPayExact', TU.coins)}</p><div class="tu-amt">${rpx(TU.amount)}</div><button class="tu-copy" data-act="tucopy">${t('tuCopy')}</button>
  ${bad ? `<div class="tu-note bad">${t(late ? 'tuLate' : 'tuBad')}</div><div class="pro-act"><button class="pbtn" data-act="tuagain">${t('tuAgain')}</button></div>` : `
  <p class="tu-exp">QRIS · ${t('tuBefore', when)}</p><div class="tu-qr"><img data-tuqr alt="QRIS"></div><p class="tu-mer">PAGEITNA · Devita Annisa - Books</p>
  <ol class="tu-steps"><li>${t('tuS1')}</li><li>${t('tuS2')}</li><li>${t('tuS3', rpx(TU.amount))}</li></ol>
  <div class="g"><button class="row" data-act="tusaveqr"><span class="rb"><span class="nm" style="color:var(--tint)">${t('tuSaveQR')}</span></span></button></div>
  ${TU.claimed ? `<div class="tu-note">${t('tuWaitConf')}</div>` : ''}
  <div class="pro-act"><button class="pbtn" data-act="${TU.claimed ? 'tucheck' : 'tuclaim'}">${t(TU.claimed ? 'tuCheck' : 'tuPaidBtn')}</button></div>
  <div class="g"><button class="row" data-act="tuproof"><span class="rb"><span class="rc"><span class="nm" style="color:var(--tint)">${t(TU.proof ? 'tuProofAgain' : 'tuProof')}</span><span class="pv wrap">${t('tuProofD')}</span></span></span></button></div>`}</div>`
                }

                /* ---------- SeftPages: langganan bulanan, dibayar koin pageitna ---------- */
                const SBU = 'https://expjvevkplueoxungbuw.supabase.co'
                  , SBK = 'sb_publishable_CKB1fEfO-J28Idzckhjelg_86zeCy0T'
                  , PTK = 'pageitna.pt'
                  , PRK = 'pageitna.pro'
                  , PG_URL = 'https://pageitna.com';
                const PACKS = [{
                    m: 1,
                    c: 15
                }, {
                    m: 3,
                    c: 40,
                    tag: 'proSave11'
                }, {
                    m: 12,
                    c: 135,
                    tag: 'proSave25'
                }];
                const CROWNI = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.5 8.2l4.3 3.4L12 5l4.2 6.6 4.3-3.4-1.6 9.8H5.1z"/><rect x="5" y="19" width="14" height="2" rx="1"/></svg>';
                const PRO = {
                    s: null,
                    st: null,
                    busy: false
                };
                try {
                    PRO.s = JSON.parse(localStorage.getItem(PTK) || 'null');
                    PRO.st = JSON.parse(localStorage.getItem(PRK) || 'null')
                } catch (e) {}
                function proSave() {
                    try {
                        PRO.s ? localStorage.setItem(PTK, JSON.stringify(PRO.s)) : localStorage.removeItem(PTK);
                        PRO.st ? localStorage.setItem(PRK, JSON.stringify(PRO.st)) : localStorage.removeItem(PRK)
                    } catch (e) {}
                }
                const isPro = () => true; // SeftPages: fitur lokal tersedia tanpa langganan/coin.
                async function sbAuth(body, grant) {
                    let r;
                    try {
                        r = await fetch(`${SBU}/auth/v1/token?grant_type=${grant}`, {
                            method: 'POST',
                            headers: {
                                apikey: SBK,
                                'Content-Type': 'application/json'
                            },
                            body: JSON.stringify(body)
                        })
                    } catch (e) {
                        throw Object.assign(new Error(t('proNet')), {
                            net: 1
                        })
                    }
                    const j = await r.json().catch( () => ({}));
                    if (!r.ok) {
                        const m = String(j.error_description || j.msg || j.message || '');
                        throw Object.assign(new Error(/confirm/i.test(m) ? t('proUnconf') : /invalid/i.test(m) ? t('proBad') : (m || t('proBad'))), {
                            status: r.status
                        })
                    }
                    return {
                        at: j.access_token,
                        rt: j.refresh_token,
                        exp: Date.now() + (j.expires_in || 3600) * 1000,
                        email: (j.user && j.user.email) || ''
                    }
                }
                async function sbTok() {
                    const x = PRO.s;
                    if (!x)
                        return null;
                    if (Date.now() < x.exp - 60e3)
                        return x.at;
                    try {
                        PRO.s = {
                            ...await sbAuth({
                                refresh_token: x.rt
                            }, 'refresh_token'),
                            name: x.name
                        };
                        proSave();
                        return PRO.s.at
                    } catch (e) {
                        if (!e.net) {
                            PRO.s = null;
                            PRO.st = null;
                            proSave()
                        }
                        return null
                    }
                }
                async function sbRpc(fn, args={}) {
                    const at = await sbTok();
                    if (!at)
                        throw Object.assign(new Error(t('proRelog')), {
                            auth: 1
                        });
                    let r;
                    try {
                        r = await fetch(`${SBU}/rest/v1/rpc/${fn}`, {
                            method: 'POST',
                            headers: {
                                apikey: SBK,
                                Authorization: 'Bearer ' + at,
                                'Content-Type': 'application/json'
                            },
                            body: JSON.stringify(args)
                        })
                    } catch (e) {
                        throw new Error(t('proNet'))
                    }
                    const j = await r.json().catch( () => null);
                    if (r.status === 401) {
                        PRO.s = null;
                        PRO.st = null;
                        proSave();
                        throw Object.assign(new Error(t('proRelog')), {
                            auth: 1
                        })
                    }
                    if (!r.ok) {
                        const m = String((j && (j.message || j.hint)) || '');
                        throw new Error(/koin tidak cukup/.test(m) ? t('proNoCoin') : /paket/.test(m) ? t('proNoPack') : (m || ('HTTP ' + r.status)))
                    }
                    return j
                }
                async function proRefresh() {
                    if (!PRO.s)
                        return;
                    try {
                        const j = await sbRpc('wa_pro_status');
                        PRO.st = {
                            until: j.until,
                            coins: +j.coins || 0,
                            owner: !!j.owner,
                            at: Date.now()
                        };
                        proSave()
                    } catch (e) {}
                    proApply()
                }
                async function proLogin(id, pw) {
                    id = String(id || '').trim();
                    if (!id || !pw) {
                        toast(t('proFill'));
                        return
                    }
                    if (PRO.busy)
                        return;
                    PRO.busy = true;
                    try {
                        let x;
                        if (id.includes('@'))
                            x = await sbAuth({
                                email: id,
                                password: pw
                            }, 'password');
                        else {
                            let r;
                            try {
                                r = await fetch(`${SBU}/functions/v1/login-username`, {
                                    method: 'POST',
                                    headers: {
                                        apikey: SBK,
                                        'Content-Type': 'application/json'
                                    },
                                    body: JSON.stringify({
                                        username: id,
                                        password: pw
                                    })
                                })
                            } catch (e) {
                                throw new Error(t('proNet'))
                            }
                            const j = await r.json().catch( () => ({}));
                            if (!r.ok || !j.access_token)
                                throw new Error(j.error || t('proBad'));
                            x = {
                                at: j.access_token,
                                rt: j.refresh_token,
                                exp: Date.now() + 3500e3,
                                email: ''
                            }
                        }
                        PRO.s = {
                            ...x,
                            name: x.email || id.replace(/^@/, '')
                        };
                        proSave();
                        await proRefresh();
                        toast(t('proHi'))
                    } catch (e) {
                        toast(e.message || t('proBad'))
                    } finally {
                        PRO.busy = false;
                        proApply()
                    }
                }
                function proLogout() {
                    const at = PRO.s && PRO.s.at;
                    if (at)
                        fetch(`${SBU}/auth/v1/logout`, {
                            method: 'POST',
                            headers: {
                                apikey: SBK,
                                Authorization: 'Bearer ' + at
                            }
                        }).catch( () => {}
                        );
                    PRO.s = null;
                    PRO.st = null;
                    proSave();
                    proApply()
                }
                async function proBuy(m) {
                    const pk = PACKS.find(x => x.m === m);
                    if (!pk || PRO.busy)
                        return;
                    if (PRO.st && PRO.st.coins < pk.c) {
                        actions([[t('tuTitle'), () => {
                            nav.stack.push({
                                p: 'protopup'
                            });
                            render('push')
                        }
                        ]], t('proNoCoinD', pk.c, PRO.st.coins));
                        return
                    }
                    PRO.busy = true;
                    try {
                        const j = await sbRpc('wa_buy_pro', {
                            months: m
                        });
                        PRO.st = {
                            ...(PRO.st || {}),
                            until: j.until,
                            coins: +j.coins || 0,
                            at: Date.now()
                        };
                        proSave();
                        toast(t('proThanks', proDate(j.until)))
                    } catch (e) {
                        toast(e.message)
                    } finally {
                        PRO.busy = false;
                        proApply()
                    }
                }
                const proDate = u => {
                    try {
                        return new Intl.DateTimeFormat(W.lang === 'en' ? 'en-GB' : 'id-ID',{
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric'
                        }).format(new Date(u))
                    } catch (e) {
                        return String(u).slice(0, 10)
                    }
                }
                ;
                function proLabel() {
                    if (!PRO.s)
                        return t('proFree');
                    if (PRO.st && PRO.st.owner)
                        return t('proOwner');
                    return isPro() ? t('proUntil', proDate(PRO.st.until)) : t('proFree')
                }
                function proApply() {
                    if (!wa)
                        return;
                    wa.toggleAttribute('data-pro', isPro());
                    if (typeof paintFrame === 'function')
                        paintFrame();
                    if (typeof isWA === 'function' && isWA()) {
                        const top = nav.stack.at(-1)?.p;
                        if (top === 'pro' || (!nav.stack.length && nav.tab === 'settings'))
                            render()
                    }
                }
                function proAsk() {
                    actions([[t('proSee'), () => {
                        nav.tab = 'settings';
                        nav.stack = [{
                            p: 'pro'
                        }];
                        render('push')
                    }
                    ]], t('proOnly'))
                }
                const proGate = fn => () => fn(); // SeftPages: tidak ada paywall.
                const proRow = () => ''; // Langganan Pro dihapus dari UI.
                function proHTML(nb) {
                    const feats = [t('proF1'), t('proF2'), t('proF3'), t('proF4'), t('proF5')].map(f => `<li>${I.check}<span>${esc(f)}</span></li>`).join('');
                    const hero = `<div class="pro-hero"><span class="pri big">${CROWNI}</span><h2>SeftPages</h2><p>${esc(t('proLead'))}</p><ul>${feats}</ul></div>`;
                    if (!PRO.s)
                        return `${nb('Pro')}<div class="sc grp">${hero}<p class="sec">${t('proLogin')}</p><div class="g pro-form"><label class="fi col"><span>${t('proId')}</span><input type="text" data-proid autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="${esc(t('proIdPh'))}"></label><label class="fi col"><span>${t('proPw')}</span><input type="password" data-propw autocomplete="current-password"></label></div><div class="pro-act"><button type="button" class="pbtn" data-act="prologin">${t('proLoginBtn')}</button></div><p class="foot">${t('proNoAcc')} <a href="${PG_URL}" target="_blank" rel="noopener">pageitna.com</a></p></div>`;
                    const own = PRO.st && PRO.st.owner
                      , act = isPro();
                    const packs = own ? '' : PACKS.map(k => `<button class="row" data-act="probuy" data-m="${k.m}"><span class="rb"><span class="rc"><span class="nm">${esc(t('proPack', k.m))}${k.tag ? ` <i class="ptag">${esc(t(k.tag))}</i>` : ''}</span><span class="pv">${esc(t('proPer', Math.round(k.c / k.m * 10) / 10))}</span></span><span class="pcoin">${k.c} ${t('proCoins')}</span></span></button>`).join('');
                    return `${nb('Pro')}<div class="sc grp">${hero}<div class="g pro-stat"><div class="row"><span class="rb"><span class="rc"><span class="nm">${esc(proLabel())}</span><span class="pv">${esc(PRO.s.name || '')}</span></span><span class="pbadge${act ? ' on' : ''}">${act ? 'PRO' : t('proFreeB')}</span></span></div><div class="row"><span class="rb"><span class="nm">${t('proBal')}</span><span class="pv">${PRO.st ? PRO.st.coins : '-'} ${t('proCoins')}</span></span></div></div>
  ${own ? '' : `<p class="sec">${t(act ? 'proExtend' : 'proChoose')}</p><div class="g">${packs}</div><p class="foot">${t('proFoot')}</p>`}
  ${TU ? `<div class="g"><button class="row" data-act="sub" data-p="probill"><span class="rb"><span class="rc"><span class="nm">${t('tuPending', TU.coins)}</span><span class="pv">${rpx(TU.amount)} · ${t(TU.st !== 'wait' ? 'tuBadShort' : TU.claimed ? 'tuWaitShort' : 'tuPayShort')}</span></span>${I.chev}</span></button></div>` : ''}<div class="g"><button class="row" data-act="sub" data-p="protopup"><span class="rb"><span class="rc"><span class="nm" style="color:var(--tint)">${t('tuTitle')}</span><span class="pv wrap">${t('tuLead')}</span></span>${I.chev}</span></button><button class="row" data-act="prologout"><span class="rb"><span class="nm red">${t('proOut')}</span></span></button></div></div>`
                }
                const $ = s => document.querySelector(s)
                  , uid = () => Math.random().toString(36).slice(2, 10);
                const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
                    '&': '&amp;',
                    '<': '&lt;',
                    '>': '&gt;',
                    '"': '&quot;',
                    "'": '&#39;'
                }[c]));
                const pad = n => String(n).padStart(2, '0')
                  , KEY = 'seftpages.wa.v1';
                const NC = ['#d3396d', '#1f7aec', '#c4532d', '#7f66ff', '#06a77d', '#e542a3', '#a5770b', '#0b8ba8'];
                const colFor = (id, grp) => {
                    const c = id === 'me' ? W.me : C(id);
                    if (c && okCol(c.col))
                        return c.col;
                    return id === 'me' ? '#e8590c' : (grp ? NC[hash(id || '') % NC.length] : '#7f66ff')
                }
                ;
                const hash = s => {
                    let h = 0;
                    for (const c of String(s))
                        h = (h * 31 + c.charCodeAt(0)) | 0;
                    return Math.abs(h)
                }
                ;
                const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
                let tt = 0;
                function toast(s) {
                    let el = $('.toast');
                    if (!el) {
                        el = document.createElement('div');
                        el.className = 'toast';
                        el.setAttribute('role', 'status');
                        document.body.append(el)
                    }
                    el.textContent = s;
                    el.hidden = false;
                    clearTimeout(tt);
                    tt = setTimeout( () => {
                        el.hidden = true
                    }
                    , 2600)
                }
                const FILE = location.protocol === 'file:';
                const isWA = () => location.hash === '#whatsapp' || /\/whatsapp\/?$/.test(location.pathname);
                function go(page) {
                    if (FILE) {
                        location.hash = page === 'whatsapp' ? 'whatsapp' : '';
                        return
                    }
                    const base = location.pathname.replace(/\/whatsapp\/?$/, '').replace(/\/index\.html$/, '').replace(/\/$/, '');
                    history.pushState(null, '', (base || '') + (page === 'whatsapp' ? '/whatsapp' : '/'));
                    route()
                }
                document.addEventListener('click', e => {
                    const a = e.target.closest('a[data-nav]');
                    if (!a || e.metaKey || e.ctrlKey || e.shiftKey)
                        return;
                    e.preventDefault();
                    go(a.dataset.nav)
                }
                );
                addEventListener('error', e => {
                    if (isWA())
                        toast('Error: ' + (e.message || 'tidak diketahui'))
                }
                );
                addEventListener('unhandledrejection', e => {
                    if (isWA())
                        toast('Error: ' + ((e.reason && (e.reason.message || e.reason)) || 'tidak diketahui'))
                }
                );
                /* no zoom: pinch, double-tap, or auto-zoom on input focus */
                document.addEventListener('gesturestart', e => e.preventDefault());
                document.addEventListener('gesturechange', e => e.preventDefault());
                document.addEventListener('touchmove', e => {
                    if (e.touches && e.touches.length > 1)
                        e.preventDefault()
                }
                , {
                    passive: false
                });
                /* kunci geser: di simulator, cuma area yang memang bisa di-scroll yang boleh ikut geser (cegah layar goyang & tarik-untuk-refresh) */
                const canScroll = el => {
                    for (; el && el.nodeType === 1 && el !== document.body; el = el.parentElement) {
                        if (el.matches('input,textarea,select,[contenteditable],[data-free]'))
                            return true;
                        const cs = getComputedStyle(el)
                          , oy = cs.overflowY
                          , ox = cs.overflowX;
                        if (((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) || ((ox === 'auto' || ox === 'scroll') && el.scrollWidth > el.clientWidth + 1))
                            return true
                    }
                    return false
                }
                ;
                let tFree = true;
                document.addEventListener('touchstart', e => {
                    tFree = !isWA() || canScroll(e.target)
                }
                , {
                    passive: true,
                    capture: true
                });
                document.addEventListener('touchmove', e => {
                    if (!tFree && e.cancelable && e.touches.length === 1)
                        e.preventDefault()
                }
                , {
                    passive: false
                });
                document.querySelectorAll('[data-donate]').forEach(b => b.addEventListener('click', () => {
                    const d = document.getElementById('donate');
                    if (!d)
                        return;
                    if (d.showModal)
                        d.showModal();
                    else
                        d.setAttribute('open', '');
                    if (b.dataset.donate === 'msg')
                        setTimeout( () => {
                            const ta = d.querySelector('textarea');
                            ta && ta.scrollIntoView({
                                block: 'center'
                            });
                            ta && ta.focus({
                                preventScroll: true
                            })
                        }
                        , 80)
                }
                ));
                (function() {
                    const rp = n => 'Rp ' + Math.max(0, Math.round(+n || 0)).toLocaleString('id-ID');
                    const esc2 = x => String(x == null ? '' : x).replace(/[&<>"]/g, c => ({
                        '&': '&amp;',
                        '<': '&lt;',
                        '>': '&gt;',
                        '"': '&quot;'
                    }[c]));
                    const item = (g, mini) => {
                        const tg = +g.target || 0
                          , got = +g.terkumpul || 0
                          , pc = tg ? Math.min(100, Math.round(got / tg * 100)) : 0
                          , done = tg && got >= tg;
                        return `<div class="gl${done ? ' done' : ''}"><div class="gl-h"><b>${esc2(g.judul)}</b><span>${done ? 'Tercapai ✓' : pc + '%'}</span></div>${!mini && g.keterangan ? `<small>${esc2(g.keterangan)}</small>` : ''}<div class="gl-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc}"><i data-w="${pc}"></i></div><div class="gl-n">${rp(got)} <em>dari ${rp(tg)}</em></div></div>`
                    }
                    ;
                    const grow = el => requestAnimationFrame( () => requestAnimationFrame( () => el.querySelectorAll('.gl-bar i').forEach(i => i.style.width = i.dataset.w + '%')));
                    fetch('https://expjvevkplueoxungbuw.supabase.co/rest/v1/donation_goals?select=judul,keterangan,target,terkumpul&order=urutan.asc,updated_at.asc', {
                        headers: {
                            apikey: 'sb_publishable_CKB1fEfO-J28Idzckhjelg_86zeCy0T'
                        },
                        cache: 'no-store'
                    }).then(r => r.ok ? r.json() : null).then(d => {
                        const gs = (Array.isArray(d) ? d : []).filter(g => g && g.judul && +g.target > 0);
                        if (!gs.length)
                            return;
                        const open = gs.find(g => (+g.terkumpul || 0) < +g.target) || gs[gs.length - 1];
                        const mini = document.querySelector('[data-goals-mini]');
                        if (mini) {
                            mini.innerHTML = `<span class="gl-k">Target berikutnya</span>${item(open, true)}`;
                            mini.hidden = false;
                            grow(mini)
                        }
                        const full = document.querySelector('[data-goals]');
                        if (full) {
                            full.innerHTML = `<span class="gl-k">Dana dipakai untuk</span>${gs.map(g => item(g, false)).join('')}`;
                            full.hidden = false;
                            const dl = document.getElementById('donate');
                            if (dl)
                                new MutationObserver( () => {
                                    if (dl.open) {
                                        full.querySelectorAll('.gl-bar i').forEach(i => i.style.width = '0');
                                        grow(full)
                                    }
                                }
                                ).observe(dl, {
                                    attributes: true,
                                    attributeFilter: ['open']
                                })
                        }
                    }
                    ).catch( () => {}
                    )
                }
                )();
                (function() {
                    const f = document.querySelector('form.dn-m');
                    if (!f)
                        return;
                    const st = f.querySelector('.dn-st')
                      , btn = f.querySelector('button[type=submit]');
                    f.addEventListener('submit', async e => {
                        e.preventDefault();
                        const msg = f.elements['pesan'].value.trim();
                        if (!msg) {
                            f.elements['pesan'].focus();
                            return
                        }
                        btn.disabled = true;
                        st.className = 'dn-st';
                        st.textContent = 'Mengirim…';
                        let r = null
                          , er = '';
                        try {
                            r = await fetch('/', {
                                method: 'POST',
                                headers: {
                                    'Content-Type': 'application/x-www-form-urlencoded'
                                },
                                body: new URLSearchParams(new FormData(f)).toString()
                            })
                        } catch (e) {
                            er = (e && e.name) || 'error'
                        }
                        btn.disabled = false;
                        if (r && r.ok) {
                            f.elements['pesan'].value = '';
                            f.elements['nama'].value = '';
                            st.className = 'dn-st ok';
                            st.textContent = 'Terkirim. Makasih udah nyempetin nulis!';
                            return
                        }
                        st.className = 'dn-st err';
                        if (!r) {
                            st.textContent = 'Pesan belum terkirim. Cek internet lalu coba lagi ya. (' + er + ')';
                            return
                        }
                        st.innerHTML = 'Pesan belum bisa dikirim dari sini (kode ' + r.status + '). <button type="button" class="dn-ig">Salin pesan &amp; buka DM Instagram</button>';
                        st.querySelector('.dn-ig').onclick = async () => {
                            const nm = f.elements['nama'].value.trim()
                              , tx = (nm ? nm + ': ' : '') + msg;
                            try {
                                await navigator.clipboard.writeText(tx)
                            } catch (_) {}
                            window.open('https://ig.me/m/devitnask', '_blank', 'noopener')
                        }
                    }
                    )
                }
                )();
                document.getElementById('donate')?.addEventListener('click', e => {
                    if (e.target.id === 'donate')
                        e.target.close()
                }
                );
                document.querySelectorAll('[data-soon]').forEach(b => b.addEventListener('click', () => toast(b.querySelector('b').textContent + ' lagi dibikin, tunggu ya.')));

                /* ---------- bahasa ---------- */
                const L = {
                    id: {
                        e2e: 'Pesan dan panggilan terenkripsi secara end-to-end. Hanya orang yang berada di chat ini yang dapat membaca, mendengarkan, atau membagikannya. Pelajari selengkapnya',
                        today: 'Hari ini',
                        addedYou: 'Rara menambahkan Anda',
                        tabStatus: 'Status',
                        tabCalls: 'Panggilan',
                        tabContacts: 'Kontak',
                        tabChats: 'Chat',
                        tabSettings: 'Pengaturan',
                        all: 'Semua',
                        unread: 'Belum dibaca',
                        fav: 'Favorit',
                        groups: 'Grup',
                        noFilter: 'Tidak ada chat di filter ini.',
                        noChats: 'Belum ada chat. Ketuk + di kanan atas untuk mulai.',
                        noContacts: 'Belum ada kontak. Ketuk + untuk menambah.',
                        myStatus: 'Status saya',
                        addStatus: 'Ketuk untuk menambahkan pembaruan status',
                        none: 'Tidak ada',
                        noCalls: 'Belum ada riwayat panggilan. Ketuk + untuk menambah.',
                        cIn: 'Masuk',
                        cOut: 'Keluar',
                        cMissed: 'Tak terjawab',
                        unknown: 'Tidak dikenal',
                        noName: 'Tanpa nama',
                        youDel: 'Anda menghapus pesan ini',
                        del: 'Pesan ini telah dihapus',
                        sticker: 'Stiker',
                        photo: 'Foto',
                        docu: 'Dokumen',
                        loc: 'Lokasi',
                        live: 'Lokasi terkini',
                        contact: 'Kontak',
                        poll: 'Polling',
                        liveUntil: x => 'Berakhir pukul ' + x,
                        liveEnded: 'Lokasi terkini berakhir',
                        stopShare: 'Berhenti berbagi',
                        viewLive: 'Lihat lokasi terkini',
                        pages: n => n + ' halaman',
                        message: 'Kirim pesan',
                        selMulti: 'Pilih satu atau lebih',
                        selOne: 'Pilih satu',
                        viewVotes: 'Lihat suara',
                        unreadN: n => n + ' pesan belum dibaca',
                        me: 'Aku',
                        meSide: 'Aku (kanan)',
                        left: ' (kiri)',
                        back: 'Kembali',
                        typeMsg: 'Ketik pesan',
                        aFoto: 'Foto',
                        sendPhotos: 'Kirim foto',
                        aVideo: 'Video',
                        aPhotoDl: 'Foto (download buram)',
                        aVideoDl: 'Video (download buram)',
                        video: 'Video',
                        download: 'Unduh',
                        mTitle: 'Tampilan',
                        mNormal: 'Normal',
                        mDownload: 'Download (buram)',
                        fPhType: 'Jenis',
                        nPhoto1: '1 foto',
                        nPhotoN: n => n + ' foto',
                        nPhoto4p: '4+ foto',
                        fMore: 'Foto lainnya (+X)',
                        aKamera: 'Kamera',
                        aLokasi: 'Lokasi',
                        aKontak: 'Kontak',
                        aDokumen: 'Dokumen',
                        aPolling: 'Polling',
                        aTanggal: 'Tanggal',
                        aInfo: 'Info',
                        aEnkripsi: 'Enkripsi',
                        aDihapus: 'Dihapus',
                        aUnread: 'Belum dibaca',
                        stickers: 'Stiker',
                        manage: 'Kelola',
                        makeSticker: 'Buat stiker',
                        stickerHint: 'Unggah gambar (PNG transparan paling bagus) untuk jadi stiker. Stiker disimpan di perangkat ini.',
                        cancel: 'Batal',
                        save: 'Simpan',
                        close: 'Tutup',
                        confirm: 'Ketuk lagi untuk konfirmasi',
                        moveUp: 'Pindah ke atas',
                        moveDown: 'Pindah ke bawah',
                        delete: 'Hapus',
                        delMsg: 'Hapus pesan',
                        editMsg: 'Edit pesan',
                        fText: 'Teks',
                        fBody: 'Isi pesan',
                        fCaption: 'Caption',
                        fTime: 'Jam',
                        fSender: 'Pengirim',
                        fTicks: 'Centang',
                        tSent: '✓ Terkirim',
                        tRecv: '✓✓ Diterima',
                        tRead: '✓✓ Dibaca',
                        fDel: 'Jadikan pesan dihapus',
                        fFile: 'Nama file',
                        fPages: 'Jumlah halaman',
                        fSize: 'Ukuran',
                        fNote: 'Keterangan',
                        fPlace: 'Nama tempat',
                        fAddr: 'Alamat',
                        fUntil: 'Berakhir pukul',
                        fEnded: 'Sudah berakhir',
                        fCard: 'Nama kontak',
                        fQ: 'Pertanyaan',
                        fOpts: 'Pilihan (satu per baris, tulis | lalu jumlah suara orang lain)',
                        fMulti: 'Boleh pilih lebih dari satu',
                        fCount: 'Jumlah pesan',
                        tDate: 'Label tanggal',
                        tInfo: 'Pesan info',
                        tE2e: 'Info enkripsi',
                        tUnread: 'Pesan belum dibaca',
                        dateChips: ['Hari ini', 'Kemarin', 'Senin', '13 Nov 2026'],
                        infoChips: ['Rara menambahkan Tama', 'Anda keluar', 'Jevan mengubah foto grup'],
                        contactInfo: 'Info kontak',
                        groupInfo: 'Info grup',
                        fName: 'Nama',
                        fGroupName: 'Nama grup',
                        fPhone: 'Nomor',
                        fSub: 'Tulisan di bawah nama',
                        phSubG: 'kosong = nama anggota',
                        phSub: 'kosong = tidak ada',
                        subChipsG: ['Rara mengetik…', 'ketuk untuk info grup'],
                        subChips: ['online', 'mengetik…', 'terakhir dilihat hari ini pukul 21.40'],
                        fWhen: 'Waktu di daftar chat',
                        phWhen: 'kosong = jam pesan terakhir',
                        whenChips: ['Kemarin', 'Senin', '30/11/26'],
                        fUnread: 'Belum dibaca',
                        fPin: 'Sematkan di atas',
                        fMute: 'Bisukan',
                        fFav: 'Favorit',
                        fMembers: 'Anggota grup',
                        noContactsShort: 'Belum ada kontak',
                        clearChat: 'Kosongkan isi chat',
                        delChat: 'Hapus chat',
                        newContact: 'Kontak baru',
                        editContact: 'Edit kontak',
                        phName: 'Nama kontak',
                        fAbout: 'Info',
                        fStory: 'Status (story)',
                        phStory: 'kosong = tidak ada status',
                        storyChips: ['Baru saja', '2 jam lalu', 'Kemarin'],
                        fSeen: 'Status sudah dilihat',
                        delContact: 'Hapus kontak',
                        myProfile: 'Profil saya',
                        fMyStatus: 'Status saya',
                        myStChips: ['Baru saja', '1 jam lalu', 'Kemarin'],
                        newCall: 'Panggilan baru',
                        editCall: 'Edit panggilan',
                        fContact: 'Kontak',
                        fKind: 'Jenis',
                        fVideo: 'Panggilan video',
                        fWhenCall: 'Waktu',
                        delCall: 'Hapus panggilan',
                        addContactFirst: 'Tambah kontak dulu di tab Kontak.',
                        newGroup: 'Grup baru',
                        fMem: 'Anggota',
                        groupCreated: n => `Anda membuat grup "${n}"`,
                        newChat: 'Chat baru',
                        markRead: 'Tandai semua sudah dibaca',
                        sStarred: 'Berbintang',
                        sLinked: 'Perangkat tertaut',
                        sAccount: 'Akun',
                        sPrivacy: 'Privasi',
                        sChats: 'Chat',
                        sNotif: 'Notifikasi',
                        sStorage: 'Penyimpanan dan data',
                        sLang: 'Bahasa aplikasi',
                        sHelp: 'Bantuan',
                        sInvite: 'Undang teman',
                        exit: 'Keluar ke My Writing Tools',
                        decor: 'Cuma pajangan biar mirip aslinya.',
                        profile: 'Profil',
                        edit: 'Edit',
                        fPhoneNum: 'Nomor telepon',
                        empty: 'Belum diisi',
                        sBg: 'Latar & bubble chat',
                        sAppear: 'Tampilan',
                        sPrefs: 'Preferensi',
                        auto: 'Otomatis',
                        light: 'Selalu terang',
                        dark: 'Selalu gelap',
                        pMsg: 'Pesan',
                        pBlue: 'Centang biru otomatis',
                        pBlueD: 'Pesan baru dari Aku langsung bercentang biru (dibaca)',
                        pDot: 'Jam pakai titik',
                        pDotD: 'Jam otomatis ditulis 23.41, bukan 23:41',
                        pPhoto: 'Foto',
                        pOrig: 'Rasio asli',
                        pOrigD: 'Foto tampil sesuai bentuk aslinya, tidak dipotong',
                        bubbleTheme: 'Tema bubble',
                        waGreen: 'WhatsApp hijau',
                        waGreenD: 'Versi terbaru, terang & gelap',
                        waClassic: 'WhatsApp klasik',
                        waClassicD: 'Hijau muda & latar krem',
                        custom: 'Warna sendiri',
                        wallpaper: 'Latar chat',
                        plain: 'Polos',
                        bgForLight: 'Mode terang',
                        bgForDark: 'Mode gelap',
                        bgModeHint: 'Pilih mode, lalu pilih latarnya. Mode terang dan gelap bisa beda.',
                        pinL: 'Sematkan',
                        unpinL: 'Lepas',
                        fReplyTo: 'Membalas',
                        you: 'Anda',
                        sRecent: 'Pembaruan terbaru',
                        sViewed: 'Sudah dilihat',
                        sOthers: 'Kontak lain',
                        justNow: 'Baru saja',
                        myStories: 'Lihat status saya',
                        addPhotoSt: 'Status foto',
                        addTextSt: 'Status teks',
                        typeStatus: 'Ketik status',
                        addCaption: 'Tambahkan keterangan…',
                        callCalling: 'Memanggil…',
                        callRinging: 'Berdering…',
                        callEnded: 'Panggilan berakhir',
                        callE2e: 'Terenkripsi end-to-end',
                        callInVoice: 'Panggilan suara WhatsApp',
                        callInVideo: 'Panggilan video WhatsApp',
                        callDecline: 'Tolak',
                        callAccept: 'Terima',
                        callRemind: 'Ingatkan saya',
                        callMsg: 'Pesan',
                        cState: 'Ubah status panggilan',
                        cLive: 'Tersambung',
                        cIncoming: 'Panggilan masuk',
                        cDur: 'Atur durasi',
                        cDurL: 'Durasi (menit:detik)',
                        cVidPhoto: 'Ganti foto video kontak',
                        cMyPhoto: 'Ganti foto kamera saya',
                        cRealCam: 'Pakai kamera asli',
                        cRealCamOff: 'Matikan kamera asli',
                        cPeople: 'Peserta panggilan',
                        cMuteP: 'Peserta yang dibisukan',
                        cToVideo: 'Ganti ke panggilan video',
                        cToVoice: 'Ganti ke panggilan suara',
                        cBack: 'Ketuk untuk kembali ke panggilan',
                        cNoCam: 'Kamera tidak bisa dibuka',
                        cPickWho: 'Foto video siapa?',
                        cAddWho: 'Tambah ke panggilan',
                        cLogOn: 'Riwayat ke chat: aktif',
                        cLogOff: 'Riwayat ke chat: mati',
                        cAllIn: 'Semua kontak sudah ikut',
                        durSec: n => n + ' detik',
                        durMin: n => n + ' menit',
                        gdT: 'Google Drive',
                        gdOn: 'Masuk dengan Google',
                        gdOnS: 'Simpan chat otomatis ke Drive',
                        gdIn: 'Masuk',
                        gdAcc: 'Akun Google',
                        gdAccOf: x => 'Akun Google ' + x,
                        gdHi: x => x ? 'Halo, ' + x + '! Chat kamu tersimpan ke Drive' : 'Berhasil masuk. Chat kamu tersimpan ke Drive',
                        gdScope: 'Centang izin Google Drive biar chat bisa disimpan',
                        gdOffQ: 'Keluar dari akun Google? Chat di HP ini tetap ada, dan file backup tetap di Drive kamu.',
                        gdOffYes: 'Keluar',
                        gdFootOn: 'Selama halaman ini terbuka, setiap perubahan otomatis tersimpan ke satu file di Google Drive kamu sendiri. Masuk dengan akun yang sama di HP atau laptop lain untuk membuka chat yang sama.',
                        gdNow: 'Simpan ke Drive sekarang',
                        gdRest: 'Pulihkan dari Drive',
                        gdOff: 'Keluar dari akun Google',
                        gdFoot: 'Chat disimpan sebagai satu file di Google Drive kamu sendiri, bukan di server kami. Situs ini cuma bisa membuka file yang dibuatnya sendiri, bukan file lain di Drive kamu.',
                        gdNever: 'Belum ada yang tersimpan',
                        gdLast: x => 'Terakhir tersimpan ' + x,
                        gdExp: 'Ada perubahan yang belum tersimpan, ketuk untuk menyambung lagi',
                        gdWait: 'Sebentar, lagi menyiapkan Google… ketuk lagi ya',
                        gdFail: 'Gagal tersambung ke Google Drive',
                        tuTitle: 'Isi koin',
                        tuLead: 'Bayar pakai QRIS langsung di sini. Koin masuk setelah pembayaran dikonfirmasi.',
                        tuChoose: 'Pilih jumlah koin',
                        tuFits: c => c >= 135 ? 'Cukup untuk Pro 12 bulan' : c >= 40 ? 'Cukup untuk Pro 3 bulan' : c >= 15 ? 'Cukup untuk Pro 1 bulan' : 'Koin pageitna',
                        tuFoot: 'Pembayaran lewat QRIS pageitna. Koin juga bisa dipakai di pageitna.com.',
                        tuMaking: 'Membuat tagihan…',
                        tuFail: 'Tagihan belum bisa dibuat. Coba lagi sebentar.',
                        tuPayExact: c => 'Bayar untuk ' + c + ' koin',
                        tuCopy: 'Salin jumlah',
                        tuCopied: 'Jumlah disalin',
                        tuBefore: w => 'Bayar sebelum ' + w,
                        tuS1: 'Buka m-banking atau e-wallet apa pun, pilih <b>Scan / QRIS</b>.',
                        tuS2: 'Bayar dari HP ini? Tekan <b>Simpan gambar QR</b>, lalu di aplikasi pilih scan dari <b>galeri</b>.',
                        tuS3: a => 'Nominal biasanya terisi otomatis. Kalau diminta mengisi sendiri, masukkan <b>persis ' + a + '</b>. Tiga angka terakhir adalah kode unik tagihanmu.',
                        tuSaveQR: 'Simpan gambar QR',
                        tuPaidBtn: 'Saya sudah bayar',
                        tuCheck: 'Cek status',
                        tuClaimed: 'Terima kasih! Pembayaranmu sedang dicek.',
                        tuWaitConf: 'Pembayaranmu sedang dicek. Koin masuk otomatis setelah dikonfirmasi, paling lama 2×24 jam.',
                        tuWaitPay: 'Belum ada pembayaran yang dikonfirmasi.',
                        tuProof: 'Kirim bukti transfer',
                        tuProofAgain: 'Ganti bukti transfer',
                        tuProofD: 'Opsional, supaya konfirmasi lebih cepat.',
                        tuSending: 'Mengirim bukti…',
                        tuProofOk: 'Bukti transfer terkirim',
                        tuPaid: c => c + ' koin sudah masuk!',
                        tuBad: 'Tagihan ini ditolak atau kedaluwarsa. Kalau kamu sudah membayar, hubungi kami lewat Instagram @devitnask.',
                        tuLate: 'Batas waktu pembayaran sudah lewat.',
                        tuAgain: 'Buat tagihan baru',
                        tuNone: 'Tidak ada tagihan.',
                        tuPending: c => 'Top up ' + c + ' koin',
                        tuPayShort: 'menunggu pembayaran',
                        tuWaitShort: 'sedang dicek',
                        tuBadShort: 'ditolak/kedaluwarsa',
                        tuHasBill: 'Masih ada tagihan yang belum dibayar. Ganti dengan tagihan baru?',
                        tuReplace: 'Buat tagihan baru',
                        proFree: 'Gratis · ada watermark',
                        proFreeB: 'Gratis',
                        proOwner: 'Pemilik · selalu Pro',
                        proUntil: d => 'Pro aktif sampai ' + d,
                        proLead: 'Langganan bulanan untuk hasil yang bersih dan fitur lengkap. Bayar pakai koin pageitna.',
                        proF1: 'Tanpa watermark',
                        proF2: 'Rasio layar 1:1 dan 4:5',
                        proF3: 'Album foto (2, 3, 4, 4+)',
                        proF4: 'Video dan download buram',
                        proF5: 'Ganti foto saat video call',
                        proLogin: 'Masuk dengan akun pageitna',
                        proId: 'Email atau username',
                        proIdPh: 'nama@email.com atau username',
                        proPw: 'Kata sandi',
                        proLoginBtn: 'Masuk',
                        proNoAcc: 'Belum punya akun? Daftar gratis di',
                        proFill: 'Isi email/username dan kata sandi dulu',
                        proBad: 'Email/username atau kata sandi salah',
                        proUnconf: 'Email akun ini belum diverifikasi. Cek kotak masuk emailmu.',
                        proNet: 'Tidak ada koneksi internet',
                        proRelog: 'Sesi habis, masuk lagi ya',
                        proHi: 'Berhasil masuk',
                        proBal: 'Saldo koin',
                        proCoins: 'koin',
                        proChoose: 'Pilih paket',
                        proExtend: 'Perpanjang',
                        proPack: m => m === 1 ? '1 bulan' : m + ' bulan',
                        proPer: c => c + ' koin/bulan',
                        proSave11: 'Hemat 11%',
                        proSave25: 'Hemat 25%',
                        proFoot: 'Masa aktif ditambahkan dari sisa langganan yang masih berjalan. Tidak diperpanjang otomatis.',
                        proTopup: 'Isi koin di pageitna.com',
                        proTopupD: 'Buka pageitna.com → Cerita → Top up, lalu bayar pakai QRIS. Setelah koin masuk, kembali ke sini dan pilih paket.',
                        proOut: 'Keluar dari akun pageitna',
                        proOutQ: 'Keluar? Watermark akan muncul lagi di perangkat ini.',
                        proPay: c => 'Bayar ' + c + ' koin',
                        proConfirm: p => 'Langganan Pro ' + p,
                        proThanks: d => 'Makasih! Pro aktif sampai ' + d,
                        proNoCoin: 'Koin tidak cukup',
                        proNoCoinD: (c, b) => 'Butuh ' + c + ' koin, saldo kamu ' + b + ' koin',
                        proNoPack: 'Paket tidak ditemukan',
                        proOnly: 'Fitur ini khusus SeftPages',
                        proSee: 'Lihat paket Pro',
                        pView: 'Tampilan chat',
                        pShape: 'Bentuk bubble',
                        pShapeD: 'Bulat seperti WhatsApp terbaru, atau klasik dengan sudut lebih kecil.',
                        shRound: 'Bulat',
                        shClassic: 'Klasik',
                        pFrame: 'Ukuran layar chat',
                        pFrameD: 'Kalau pilih 1:1 atau 4:5, kolom ketik naik sehingga layar dari atas sampai kolom ketik pas dengan rasio itu. Tinggal screenshot lalu potong.',
                        frFull: 'Layar penuh',
                        gdApiOff: 'Google Drive API belum diaktifkan di Google Cloud (kode 403)',
                        gdPopup: 'Jendela login Google diblokir. Izinkan pop-up lalu coba lagi',
                        gdBad: 'Belum tersimpan ke Drive',
                        gdSaved: 'Tersimpan di Google Drive',
                        gdNone: 'Belum ada backup di Google Drive',
                        gdAskT: 'Ada backup di Google Drive',
                        gdUseDrive: 'Pakai backup Drive (ganti chat di HP ini)',
                        gdUseHere: 'Pakai chat di HP ini (timpa backup Drive)',
                        gdConfirmRest: 'Ganti semua chat di HP ini dengan backup Drive',
                        gdOffDone: 'Sudah keluar. File backup tetap ada di Drive kamu.',
                        gdSync: 'Simpan ke Drive',
                        gdNudgeT: 'Belum tersimpan ke Drive',
                        gdLoginT: 'Biar chat nggak hilang',
                        gdLoginS: 'Masuk dengan Google, nanti chat tersimpan otomatis ke Drive kamu.',
                        gdNudgeS: 'Sambungan ke Google habis. Ketuk Simpan biar perubahan terbaru ikut aman.',
                        bkT: 'Simpan cadangan chat',
                        bkS: 'Chat cuma tersimpan di browser ini. Ketuk Backup, lalu simpan filenya ke Google Drive, iCloud, atau Files biar aman.',
                        bkBtn: 'Backup',
                        edited: 'Diedit',
                        fEdited: 'Tandai diedit',
                        fFwd: 'Tanda diteruskan',
                        fwd1: 'Diteruskan',
                        fwd2: 'Sering diteruskan',
                        cropT: 'Pindahkan dan skalakan',
                        cropHint: 'Geser dan cubit untuk mengatur',
                        choose: 'Pilih',
                        rxMore: 'Reaksi lain',
                        rxEmoji: 'Emoji',
                        rxCount: 'Jumlah reaksi',
                        rxClear: 'Hapus semua reaksi',
                        fCol: 'Warna nama',
                        colAuto: 'Otomatis',
                        colPick: 'Pilih warna lain',
                        pClk: 'Jam pesan baru',
                        pClkD: 'Otomatis: jam maju pelan kayak chat beneran, mulai dari jam pesan terakhir.',
                        clkAuto: 'Otomatis',
                        clkNow: 'Jam sekarang',
                        clkSame: 'Sama dengan pesan sebelumnya',
                        reply: 'Balas',
                        stReplied: 'Balasan terkirim',
                        stAddReply: 'Tambah balasan dari kontak',
                        stReplyAdded: 'Balasan masuk ke chat',
                        stGone: 'Status ini sudah tidak ada',
                        stLbl: 'Status',
                        fFrom: 'Dari',
                        noContactsYet: 'Tambah kontak dulu',
                        typeReply: 'Tulis balasan dulu',
                        views: n => n + ' dilihat',
                        editStory: 'Edit status',
                        delStory: 'Hapus status',
                        fViews: 'Jumlah dilihat',
                        stTimeChips: ['Baru saja', '5 menit lalu', '1 jam lalu', 'Kemarin, 21.30'],
                        voiceCall: 'Panggilan suara',
                        videoCall: 'Panggilan video',
                        missedVoice: 'Panggilan suara tak terjawab',
                        missedVideo: 'Panggilan video tak terjawab',
                        tapCallBack: 'Ketuk untuk menelepon balik',
                        noAnswer: 'Tidak dijawab',
                        fCallType: 'Jenis panggilan',
                        fMissed: 'Tak terjawab',
                        fDur: 'Durasi',
                        durChips: ['1 menit', '2 menit', '12 menit', 'Tidak dijawab'],
                        aCall: 'Panggilan',
                        aVoice: 'Voice note',
                        aVnote: 'Video bulat',
                        aOnce: 'Sekali lihat',
                        onceP: 'Foto',
                        onceV: 'Video',
                        onceOpened: 'Dibuka',
                        onceTP: 'Foto sekali lihat',
                        onceTV: 'Video sekali lihat',
                        onceNote: 'Foto ini cuma bisa dilihat sekali.',
                        onceNoteV: 'Video ini cuma bisa dilihat sekali.',
                        onceCover: 'Pilih sampul video (opsional)',
                        onceNoCover: 'Tanpa sampul',
                        fOnceType: 'Jenis',
                        fOpened: 'Sudah dibuka',
                        voice: 'Pesan suara',
                        videoNote: 'Pesan video',
                        recording: 'Merekam…',
                        micDenied: 'Mikrofon tidak bisa dipakai. Voice note dibuat tanpa rekaman, isi durasinya sendiri.',
                        recMax: 'Maksimal 60 detik.',
                        sFont: 'Ukuran teks',
                        fsDemoIn: 'kamu udah sampai?',
                        fsDemoOut: 'udah, baru aja 😮‍💨',
                        fsHint: 'Berlaku untuk semua bubble chat.',
                        pickSender: 'Kirim sebagai',
                        waDefault: 'Bawaan',
                        pattern: 'Motif',
                        ownPhoto: 'Foto sendiri',
                        backup: 'Backup data (.json)',
                        restore: 'Pulihkan dari backup',
                        reset: 'Kosongkan semua data',
                        resetConfirm: 'Ketuk lagi: semua chat & kontak dihapus',
                        foot: 'Semua data hanya tersimpan di perangkat ini. Ganti perangkat atau hapus data browser, semuanya hilang.',
                        tBackupSaved: 'Backup tersimpan.',
                        tCanceled: 'Dibatalkan.',
                        dlBackup: 'Unduh file backup',
                        tRestored: 'Data dipulihkan.',
                        tBadBackup: 'File backup tidak valid.',
                        tReset: 'Semua data dikosongkan.',
                        tFull: 'Memori browser penuh. Backup data, lalu hapus foto/stiker lama.',
                        tBadPhoto: 'Foto tidak bisa dibaca.',
                        tBadImg: 'Gambar tidak bisa dibaca.',
                        tNoContacts: 'Belum ada kontak.',
                        sendLoc: 'Kirim lokasi',
                        shareLive: 'Bagikan lokasi terkini',
                        sendCurrent: 'Kirim lokasi Anda saat ini',
                        accurate: 'Akurat hingga 10 meter',
                        nearby: 'Tempat terdekat',
                        orType: 'Atau tulis tempat sendiri',
                        sendPlace: 'Kirim tempat ini',
                        durTitle: 'Bagikan lokasi terkini selama',
                        d15: '15 menit',
                        d60: '1 jam',
                        d480: '8 jam',
                        nLock: 'Layar kunci',
                        nView: 'Lihat layar kunci',
                        nTime: 'Jam',
                        nDate: 'Tanggal',
                        phAuto: 'kosong = otomatis',
                        nWall: 'Wallpaper',
                        nPreview: 'Tampilkan pratinjau',
                        nList: 'Notifikasi di layar kunci',
                        nAdd: 'Tambah notifikasi',
                        nEdit: 'Edit notifikasi',
                        fFrom: 'Dari',
                        other: 'Lainnya (tulis nama)',
                        fNameOpt: 'Nama (opsional)',
                        fGroupOpt: 'Grup (opsional)',
                        notifWhen: ['sekarang', '2m lalu', '9.30'],
                        nBanner: 'Notifikasi di dalam aplikasi',
                        nKind: 'Jenis',
                        kMsg: 'Pesan',
                        kVoice: 'Telepon suara',
                        kVideo: 'Panggilan video',
                        cbVoice: 'whatsapp audio...',
                        cbVideo: 'whatsapp video...',
                        nChat: 'Dari chat',
                        nMsg: 'Pesan',
                        nDelay: 'Muncul',
                        now: 'Sekarang',
                        secs: n => n + ' detik',
                        nHold: 'Lama tampil',
                        hold4: '4 detik',
                        holdForever: 'Sampai diketuk',
                        nAddChat: 'Masukkan juga ke chat',
                        nSend: 'Kirim notifikasi',
                        nSendFoot: 'Setelah dipencet, kamu dibawa ke daftar chat. Banner muncul sesuai waktu yang dipilih, jadi masih sempat pindah ke layar lain.',
                        tNotifSoon: n => `Notifikasi muncul dalam ${n} detik.`,
                        nNeedText: 'Isi pesannya dulu.',
                        notification: 'Notifikasi',
                        lockHint: 'Ketuk notifikasi untuk edit. Ketuk area lain untuk keluar.',
                        nEmpty: 'Belum ada notifikasi.',
                        pickAll: 'Semua chat'
                    },
                    en: {
                        e2e: 'Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them. Learn more',
                        today: 'Today',
                        addedYou: 'Rara added you',
                        tabStatus: 'Updates',
                        tabCalls: 'Calls',
                        tabContacts: 'Contacts',
                        tabChats: 'Chats',
                        tabSettings: 'Settings',
                        all: 'All',
                        unread: 'Unread',
                        fav: 'Favourites',
                        groups: 'Groups',
                        noFilter: 'No chats in this filter.',
                        noChats: 'No chats yet. Tap + at the top right to start.',
                        noContacts: 'No contacts yet. Tap + to add one.',
                        myStatus: 'My status',
                        addStatus: 'Tap to add status update',
                        none: 'None',
                        noCalls: 'No recent calls. Tap + to add one.',
                        cIn: 'Incoming',
                        cOut: 'Outgoing',
                        cMissed: 'Missed',
                        unknown: 'Unknown',
                        noName: 'No name',
                        youDel: 'You deleted this message',
                        del: 'This message was deleted',
                        sticker: 'Sticker',
                        photo: 'Photo',
                        docu: 'Document',
                        loc: 'Location',
                        live: 'Live location',
                        contact: 'Contact',
                        poll: 'Poll',
                        liveUntil: x => 'Until ' + x,
                        liveEnded: 'Live location ended',
                        stopShare: 'Stop sharing',
                        viewLive: 'View live location',
                        pages: n => n + (n == 1 ? ' page' : ' pages'),
                        message: 'Message',
                        selMulti: 'Select one or more',
                        selOne: 'Select one',
                        viewVotes: 'View votes',
                        unreadN: n => n + (n == 1 ? ' unread message' : ' unread messages'),
                        me: 'Me',
                        meSide: 'Me (right)',
                        left: ' (left)',
                        back: 'Back',
                        typeMsg: 'Type a message',
                        aFoto: 'Photos',
                        sendPhotos: 'Send photos',
                        aVideo: 'Video',
                        aPhotoDl: 'Photo (blurred download)',
                        aVideoDl: 'Video (blurred download)',
                        video: 'Video',
                        download: 'Download',
                        mTitle: 'Display',
                        mNormal: 'Normal',
                        mDownload: 'Download (blurred)',
                        fPhType: 'Type',
                        nPhoto1: '1 photo',
                        nPhotoN: n => n + ' photos',
                        nPhoto4p: '4+ photos',
                        fMore: 'More photos (+X)',
                        aKamera: 'Camera',
                        aLokasi: 'Location',
                        aKontak: 'Contact',
                        aDokumen: 'Document',
                        aPolling: 'Poll',
                        aTanggal: 'Date',
                        aInfo: 'Info',
                        aEnkripsi: 'Encryption',
                        aDihapus: 'Deleted',
                        aUnread: 'Unread',
                        stickers: 'Stickers',
                        manage: 'Manage',
                        makeSticker: 'New sticker',
                        stickerHint: 'Upload an image (transparent PNG works best) to make a sticker. Stickers stay on this device.',
                        cancel: 'Cancel',
                        save: 'Save',
                        close: 'Close',
                        confirm: 'Tap again to confirm',
                        moveUp: 'Move up',
                        moveDown: 'Move down',
                        delete: 'Delete',
                        delMsg: 'Delete message',
                        editMsg: 'Edit message',
                        fText: 'Text',
                        fBody: 'Message',
                        fCaption: 'Caption',
                        fTime: 'Time',
                        fSender: 'Sender',
                        fTicks: 'Ticks',
                        tSent: '✓ Sent',
                        tRecv: '✓✓ Delivered',
                        tRead: '✓✓ Read',
                        fDel: 'Show as deleted',
                        fFile: 'File name',
                        fPages: 'Pages',
                        fSize: 'Size',
                        fNote: 'Caption',
                        fPlace: 'Place name',
                        fAddr: 'Address',
                        fUntil: 'Until',
                        fEnded: 'Ended',
                        fCard: 'Contact name',
                        fQ: 'Question',
                        fOpts: 'Options (one per line, add | and other people’s votes)',
                        fMulti: 'Allow multiple answers',
                        fCount: 'Message count',
                        tDate: 'Date label',
                        tInfo: 'Info message',
                        tE2e: 'Encryption notice',
                        tUnread: 'Unread messages',
                        dateChips: ['Today', 'Yesterday', 'Monday', '13 Nov 2026'],
                        infoChips: ['Rara added Tama', 'You left', 'Jevan changed the group photo'],
                        contactInfo: 'Contact info',
                        groupInfo: 'Group info',
                        fName: 'Name',
                        fGroupName: 'Group name',
                        fPhone: 'Phone',
                        fSub: 'Text under name',
                        phSubG: 'empty = member names',
                        phSub: 'empty = none',
                        subChipsG: ['Rara is typing…', 'tap here for group info'],
                        subChips: ['online', 'typing…', 'last seen today at 21:40'],
                        fWhen: 'Time in chat list',
                        phWhen: 'empty = last message time',
                        whenChips: ['Yesterday', 'Monday', '30/11/26'],
                        fUnread: 'Unread count',
                        fPin: 'Pin to top',
                        fMute: 'Mute',
                        fFav: 'Favourite',
                        fMembers: 'Members',
                        noContactsShort: 'No contacts yet',
                        clearChat: 'Clear chat',
                        delChat: 'Delete chat',
                        newContact: 'New contact',
                        editContact: 'Edit contact',
                        phName: 'Contact name',
                        fAbout: 'About',
                        fStory: 'Status (story)',
                        phStory: 'empty = no status',
                        storyChips: ['Just now', '2h ago', 'Yesterday'],
                        fSeen: 'Status already seen',
                        delContact: 'Delete contact',
                        myProfile: 'My profile',
                        fMyStatus: 'My status',
                        myStChips: ['Just now', '1h ago', 'Yesterday'],
                        newCall: 'New call',
                        editCall: 'Edit call',
                        fContact: 'Contact',
                        fKind: 'Type',
                        fVideo: 'Video call',
                        fWhenCall: 'Time',
                        delCall: 'Delete call',
                        addContactFirst: 'Add a contact first in the Contacts tab.',
                        newGroup: 'New group',
                        fMem: 'Members',
                        groupCreated: n => `You created group "${n}"`,
                        newChat: 'New chat',
                        markRead: 'Mark all as read',
                        sStarred: 'Starred',
                        sLinked: 'Linked devices',
                        sAccount: 'Account',
                        sPrivacy: 'Privacy',
                        sChats: 'Chats',
                        sNotif: 'Notifications',
                        sStorage: 'Storage and data',
                        sLang: 'App language',
                        sHelp: 'Help',
                        sInvite: 'Invite a friend',
                        exit: 'Back to My Writing Tools',
                        decor: 'Just for looks.',
                        profile: 'Profile',
                        edit: 'Edit',
                        fPhoneNum: 'Phone number',
                        empty: 'Not set',
                        sBg: 'Wallpaper & bubbles',
                        sAppear: 'Theme',
                        sPrefs: 'Preferences',
                        auto: 'Automatic',
                        light: 'Always light',
                        dark: 'Always dark',
                        pMsg: 'Messages',
                        pBlue: 'Auto blue ticks',
                        pBlueD: 'New messages from Me are marked read right away',
                        pDot: 'Dot in times',
                        pDotD: 'Auto times are written 23.41 instead of 23:41',
                        pPhoto: 'Photos',
                        pOrig: 'Original ratio',
                        pOrigD: 'Photos keep their original shape, uncropped',
                        bubbleTheme: 'Bubble theme',
                        waGreen: 'WhatsApp green',
                        waGreenD: 'Latest look, light & dark',
                        waClassic: 'WhatsApp classic',
                        waClassicD: 'Light green & cream background',
                        custom: 'Custom colour',
                        wallpaper: 'Chat wallpaper',
                        plain: 'Plain',
                        bgForLight: 'Light mode',
                        bgForDark: 'Dark mode',
                        bgModeHint: 'Pick a mode, then its wallpaper. Light and dark can differ.',
                        pinL: 'Pin',
                        unpinL: 'Unpin',
                        fReplyTo: 'Reply to',
                        you: 'You',
                        sRecent: 'Recent updates',
                        sViewed: 'Viewed updates',
                        sOthers: 'Other contacts',
                        justNow: 'Just now',
                        myStories: 'View my status',
                        addPhotoSt: 'Photo status',
                        addTextSt: 'Text status',
                        typeStatus: 'Type a status',
                        addCaption: 'Add a caption…',
                        callCalling: 'Calling…',
                        callRinging: 'Ringing…',
                        callEnded: 'Call ended',
                        callE2e: 'End-to-end encrypted',
                        callInVoice: 'WhatsApp voice call',
                        callInVideo: 'WhatsApp video call',
                        callDecline: 'Decline',
                        callAccept: 'Accept',
                        callRemind: 'Remind me',
                        callMsg: 'Message',
                        cState: 'Change call status',
                        cLive: 'Connected',
                        cIncoming: 'Incoming call',
                        cDur: 'Set duration',
                        cDurL: 'Duration (min:sec)',
                        cVidPhoto: 'Change contact video photo',
                        cMyPhoto: 'Change my camera photo',
                        cRealCam: 'Use real camera',
                        cRealCamOff: 'Turn off real camera',
                        cPeople: 'Call participants',
                        cMuteP: 'Muted participants',
                        cToVideo: 'Switch to video call',
                        cToVoice: 'Switch to voice call',
                        cBack: 'Tap to return to call',
                        cNoCam: 'Camera unavailable',
                        cPickWho: 'Whose video photo?',
                        cAddWho: 'Add to call',
                        cLogOn: 'Save to chat history: on',
                        cLogOff: 'Save to chat history: off',
                        cAllIn: 'All contacts are already in the call',
                        durSec: n => n + (n == 1 ? ' sec' : ' secs'),
                        durMin: n => n + (n == 1 ? ' min' : ' mins'),
                        gdT: 'Google Drive',
                        gdOn: 'Sign in with Google',
                        gdOnS: 'Save chats to Drive automatically',
                        gdIn: 'Sign in',
                        gdAcc: 'Google account',
                        gdAccOf: x => 'Google account ' + x,
                        gdHi: x => x ? 'Hi, ' + x + '! Your chats are saved to Drive' : 'Signed in. Your chats are saved to Drive',
                        gdScope: 'Tick the Google Drive permission so chats can be saved',
                        gdOffQ: 'Sign out of Google? Chats on this device stay, and the backup file stays in your Drive.',
                        gdOffYes: 'Sign out',
                        gdFootOn: 'While this page is open, every change saves automatically to one file in your own Google Drive. Sign in with the same account on another phone or laptop to open the same chats.',
                        gdNow: 'Save to Drive now',
                        gdRest: 'Restore from Drive',
                        gdOff: 'Sign out of Google',
                        gdFoot: 'Chats are saved as one file in your own Google Drive, not on our server. This site can only open the file it created, not other files in your Drive.',
                        gdNever: 'Nothing saved yet',
                        gdLast: x => 'Last saved ' + x,
                        gdExp: 'Unsaved changes, tap to reconnect',
                        gdWait: 'Getting Google ready… tap again',
                        gdFail: 'Could not connect to Google Drive',
                        tuTitle: 'Top up coins',
                        tuLead: 'Pay with QRIS right here. Coins arrive once the payment is confirmed.',
                        tuChoose: 'Choose coins',
                        tuFits: c => c >= 135 ? 'Enough for 12 months of Pro' : c >= 40 ? 'Enough for 3 months of Pro' : c >= 15 ? 'Enough for 1 month of Pro' : 'pageitna coins',
                        tuFoot: 'Paid through pageitna QRIS. Coins can also be used on pageitna.com.',
                        tuMaking: 'Creating the bill…',
                        tuFail: 'Could not create the bill. Try again shortly.',
                        tuPayExact: c => 'Pay for ' + c + ' coins',
                        tuCopy: 'Copy amount',
                        tuCopied: 'Amount copied',
                        tuBefore: w => 'Pay before ' + w,
                        tuS1: 'Open any banking or e-wallet app and choose <b>Scan / QRIS</b>.',
                        tuS2: 'Paying from this phone? Tap <b>Save QR image</b>, then scan it from your <b>gallery</b> in the app.',
                        tuS3: a => 'The amount is usually filled in. If asked, enter <b>exactly ' + a + '</b>. The last three digits are your unique code.',
                        tuSaveQR: 'Save QR image',
                        tuPaidBtn: 'I have paid',
                        tuCheck: 'Check status',
                        tuClaimed: 'Thank you! Your payment is being checked.',
                        tuWaitConf: 'Your payment is being checked. Coins arrive automatically once confirmed, within 2×24 hours.',
                        tuWaitPay: 'No confirmed payment yet.',
                        tuProof: 'Send payment proof',
                        tuProofAgain: 'Replace payment proof',
                        tuProofD: 'Optional, makes confirmation faster.',
                        tuSending: 'Sending proof…',
                        tuProofOk: 'Payment proof sent',
                        tuPaid: c => c + ' coins have arrived!',
                        tuBad: 'This bill was rejected or expired. If you already paid, contact us on Instagram @devitnask.',
                        tuLate: 'The payment deadline has passed.',
                        tuAgain: 'Create a new bill',
                        tuNone: 'No bill.',
                        tuPending: c => 'Top up ' + c + ' coins',
                        tuPayShort: 'waiting for payment',
                        tuWaitShort: 'being checked',
                        tuBadShort: 'rejected/expired',
                        tuHasBill: 'You still have an unpaid bill. Replace it with a new one?',
                        tuReplace: 'Create a new bill',
                        proFree: 'Free · with watermark',
                        proFreeB: 'Free',
                        proOwner: 'Owner · always Pro',
                        proUntil: d => 'Pro active until ' + d,
                        proLead: 'A monthly plan for clean results and every feature. Pay with pageitna coins.',
                        proF1: 'No watermark',
                        proF2: '1:1 and 4:5 screen ratio',
                        proF3: 'Photo albums (2, 3, 4, 4+)',
                        proF4: 'Videos and blurred downloads',
                        proF5: 'Change photos during video calls',
                        proLogin: 'Sign in with your pageitna account',
                        proId: 'Email or username',
                        proIdPh: 'name@email.com or username',
                        proPw: 'Password',
                        proLoginBtn: 'Sign in',
                        proNoAcc: 'No account yet? Sign up free at',
                        proFill: 'Enter your email/username and password',
                        proBad: 'Wrong email/username or password',
                        proUnconf: 'This account email is not verified yet. Check your inbox.',
                        proNet: 'No internet connection',
                        proRelog: 'Session expired, please sign in again',
                        proHi: 'Signed in',
                        proBal: 'Coin balance',
                        proCoins: 'coins',
                        proChoose: 'Choose a plan',
                        proExtend: 'Extend',
                        proPack: m => m === 1 ? '1 month' : m + ' months',
                        proPer: c => c + ' coins/month',
                        proSave11: 'Save 11%',
                        proSave25: 'Save 25%',
                        proFoot: 'Time is added on top of any remaining subscription. It does not renew automatically.',
                        proTopup: 'Top up coins at pageitna.com',
                        proTopupD: 'Open pageitna.com → Cerita → Top up and pay with QRIS. Once the coins arrive, come back here and pick a plan.',
                        proOut: 'Sign out of pageitna',
                        proOutQ: 'Sign out? The watermark will come back on this device.',
                        proPay: c => 'Pay ' + c + ' coins',
                        proConfirm: p => 'Pro subscription ' + p,
                        proThanks: d => 'Thank you! Pro is active until ' + d,
                        proNoCoin: 'Not enough coins',
                        proNoCoinD: (c, b) => 'You need ' + c + ' coins, your balance is ' + b,
                        proNoPack: 'Plan not found',
                        proOnly: 'This feature is for SeftPages',
                        proSee: 'See Pro plans',
                        pView: 'Chat view',
                        pShape: 'Bubble shape',
                        pShapeD: 'Round like the latest WhatsApp, or classic with smaller corners.',
                        shRound: 'Round',
                        shClassic: 'Classic',
                        pFrame: 'Chat screen size',
                        pFrameD: 'With 1:1 or 4:5, the typing bar moves up so the screen from the top down to the typing bar fits that ratio. Just screenshot and crop.',
                        frFull: 'Full screen',
                        gdApiOff: 'Google Drive API is not enabled in Google Cloud (code 403)',
                        gdPopup: 'The Google sign-in window was blocked. Allow pop-ups and try again',
                        gdBad: 'Not saved to Drive yet',
                        gdSaved: 'Saved to Google Drive',
                        gdNone: 'No backup in Google Drive yet',
                        gdAskT: 'Found a backup in Google Drive',
                        gdUseDrive: 'Use Drive backup (replace chats on this device)',
                        gdUseHere: 'Use chats on this device (overwrite Drive backup)',
                        gdConfirmRest: 'Replace all chats on this device with the Drive backup',
                        gdOffDone: 'Signed out. The backup file stays in your Drive.',
                        gdSync: 'Save to Drive',
                        gdNudgeT: 'Not saved to Drive yet',
                        gdLoginT: 'Keep your chats safe',
                        gdLoginS: 'Sign in with Google and chats save automatically to your Drive.',
                        gdNudgeS: 'Your Google session ended. Tap Save to keep the latest changes safe.',
                        bkT: 'Back up your chats',
                        bkS: 'Chats live in this browser only. Tap Back up and save the file to Google Drive, iCloud or Files to keep them safe.',
                        bkBtn: 'Back up',
                        edited: 'Edited',
                        fEdited: 'Mark as edited',
                        fFwd: 'Forwarded label',
                        fwd1: 'Forwarded',
                        fwd2: 'Forwarded many times',
                        cropT: 'Move and scale',
                        cropHint: 'Drag and pinch to adjust',
                        choose: 'Choose',
                        rxMore: 'Other reaction',
                        rxEmoji: 'Emoji',
                        rxCount: 'Reaction count',
                        rxClear: 'Remove all reactions',
                        fCol: 'Name color',
                        colAuto: 'Automatic',
                        colPick: 'Pick another color',
                        pClk: 'Time for new messages',
                        pClkD: 'Automatic: time moves forward naturally, starting from the last message.',
                        clkAuto: 'Automatic',
                        clkNow: 'Current time',
                        clkSame: 'Same as previous message',
                        reply: 'Reply',
                        stReplied: 'Reply sent',
                        stAddReply: 'Add a reply from a contact',
                        stReplyAdded: 'Reply added to the chat',
                        stGone: 'This status is no longer available',
                        stLbl: 'Status',
                        fFrom: 'From',
                        noContactsYet: 'Add a contact first',
                        typeReply: 'Write a reply first',
                        views: n => n + (n == 1 ? ' view' : ' views'),
                        editStory: 'Edit status',
                        delStory: 'Delete status',
                        fViews: 'Views',
                        stTimeChips: ['Just now', '5 minutes ago', '1 hour ago', 'Yesterday, 21:30'],
                        voiceCall: 'Voice call',
                        videoCall: 'Video call',
                        missedVoice: 'Missed voice call',
                        missedVideo: 'Missed video call',
                        tapCallBack: 'Tap to call back',
                        noAnswer: 'No answer',
                        fCallType: 'Call type',
                        fMissed: 'Missed',
                        fDur: 'Duration',
                        durChips: ['1 min', '2 min', '12 min', 'No answer'],
                        aCall: 'Call',
                        aVoice: 'Voice note',
                        aVnote: 'Video note',
                        aOnce: 'View once',
                        onceP: 'Photo',
                        onceV: 'Video',
                        onceOpened: 'Opened',
                        onceTP: 'View once photo',
                        onceTV: 'View once video',
                        onceNote: 'This photo can only be viewed once.',
                        onceNoteV: 'This video can only be viewed once.',
                        onceCover: 'Choose video cover (optional)',
                        onceNoCover: 'No cover',
                        fOnceType: 'Type',
                        fOpened: 'Opened',
                        voice: 'Voice message',
                        videoNote: 'Video message',
                        recording: 'Recording…',
                        micDenied: 'Microphone unavailable. Made a voice note without audio; set its length yourself.',
                        recMax: 'Max 60 seconds.',
                        sFont: 'Text size',
                        fsDemoIn: 'are you there yet?',
                        fsDemoOut: 'yep, just got here 😮‍💨',
                        fsHint: 'Applies to every chat bubble.',
                        pickSender: 'Send as',
                        waDefault: 'Default',
                        pattern: 'Pattern',
                        ownPhoto: 'Own photo',
                        backup: 'Back up data (.json)',
                        restore: 'Restore from backup',
                        reset: 'Clear all data',
                        resetConfirm: 'Tap again: all chats & contacts are deleted',
                        foot: 'All data stays on this device only. Switch devices or clear browser data and it’s gone.',
                        tBackupSaved: 'Backup saved.',
                        tCanceled: 'Cancelled.',
                        dlBackup: 'Download backup file',
                        tRestored: 'Data restored.',
                        tBadBackup: 'Invalid backup file.',
                        tReset: 'All data cleared.',
                        tFull: 'Browser storage is full. Back up, then remove old photos/stickers.',
                        tBadPhoto: 'Could not read that photo.',
                        tBadImg: 'Could not read that image.',
                        tNoContacts: 'No contacts yet.',
                        sendLoc: 'Send location',
                        shareLive: 'Share live location',
                        sendCurrent: 'Send your current location',
                        accurate: 'Accurate to 10 metres',
                        nearby: 'Nearby places',
                        orType: 'Or type your own place',
                        sendPlace: 'Send this place',
                        durTitle: 'Share live location for',
                        d15: '15 minutes',
                        d60: '1 hour',
                        d480: '8 hours',
                        nLock: 'Lock screen',
                        nView: 'Show lock screen',
                        nTime: 'Time',
                        nDate: 'Date',
                        phAuto: 'empty = automatic',
                        nWall: 'Wallpaper',
                        nPreview: 'Show previews',
                        nList: 'Lock screen notifications',
                        nAdd: 'Add notification',
                        nEdit: 'Edit notification',
                        fFrom: 'From',
                        other: 'Other (type a name)',
                        fNameOpt: 'Name (optional)',
                        fGroupOpt: 'Group (optional)',
                        notifWhen: ['now', '2m ago', '9:30'],
                        nBanner: 'In-app notification',
                        nKind: 'Type',
                        kMsg: 'Message',
                        kVoice: 'Voice call',
                        kVideo: 'Video call',
                        cbVoice: 'whatsapp audio...',
                        cbVideo: 'whatsapp video...',
                        nChat: 'From chat',
                        nMsg: 'Message',
                        nDelay: 'Appears',
                        now: 'Now',
                        secs: n => n + ' seconds',
                        nHold: 'Stays',
                        hold4: '4 seconds',
                        holdForever: 'Until tapped',
                        nAddChat: 'Also add to the chat',
                        nSend: 'Send notification',
                        nSendFoot: 'After you tap it you go to the chat list. The banner drops in after the chosen delay, so you still have time to switch screens.',
                        tNotifSoon: n => `Notification in ${n} seconds.`,
                        nNeedText: 'Type the message first.',
                        notification: 'Notification',
                        lockHint: 'Tap a notification to edit it. Tap anywhere else to close.',
                        nEmpty: 'No notifications yet.',
                        pickAll: 'All chats'
                    }
                };
                let W = null;
                const t = (k, ...a) => {
                    const d = L[W && W.lang] || L.id
                      , v = k in d ? d[k] : (k in L.id ? L.id[k] : k);
                    return typeof v === 'function' ? v(...a) : v
                }
                ;

                /* ---------- data ---------- */
                const WP = {
                    g1: 'linear-gradient(165deg,#283c86 0%,#4a8fc4 52%,#f3c4a2 100%)',
                    g2: 'linear-gradient(170deg,#ff9a8b 0%,#ff6a88 50%,#ff99ac 100%)',
                    g3: 'linear-gradient(170deg,#0f2027 0%,#203a43 50%,#2c5364 100%)',
                    g4: 'linear-gradient(165deg,#a8e063 0%,#56ab2f 100%)',
                    g5: 'linear-gradient(170deg,#1c1c1e,#000)'
                };
                const defLock = () => ({
                    time: '',
                    date: '',
                    wp: 'g1',
                    wpImg: null,
                    preview: true,
                    notifs: []
                });
                function sample() {
                    return {
                        v: 2,
                        ui: 4,
                        lang: W && W.lang || 'id',
                        me: {
                            name: 'Aku',
                            about: '',
                            phone: '',
                            avatar: null,
                            st: ''
                        },
                        theme: W && W.theme || 'light',
                        bg: {
                            t: 'wa'
                        },
                        bgD: {
                            t: 'wa'
                        },
                        bgImg: null,
                        bgImgD: null,
                        stickers: W && Array.isArray(W.stickers) ? W.stickers : [],
                        prefs: {
                            orig: false,
                            blue: true,
                            dot: true,
                            bubble: 'wa',
                            fs: 16.5
                        },
                        contacts: [],
                        chats: [],
                        calls: [],
                        lock: defLock(),
                        notif: {
                            chat: '',
                            text: '',
                            delay: 3,
                            hold: false,
                            add: true
                        }
                    }
                }
                function norm() {
                    if (!W.bgD || typeof W.bgD !== 'object')
                        W.bgD = {
                            ...(W.bg || {
                                t: 'wa'
                            })
                        };
                    if (!('bgImgD' in W))
                        W.bgImgD = null;
                    W.ui = 4;
                    W.lang = W.lang === 'en' ? 'en' : 'id';
                    W.prefs = {
                        orig: false,
                        blue: true,
                        dot: true,
                        bubble: '#3b67e0',
                        fs: 16.5,
                        ...(W.prefs || {})
                    };
                    W.stickers = Array.isArray(W.stickers) ? W.stickers : [];
                    W.calls = Array.isArray(W.calls) ? W.calls : [];
                    W.me = {
                        name: 'Aku',
                        about: '',
                        phone: '',
                        avatar: null,
                        st: '',
                        ...(W.me || {})
                    };
                    if (!Array.isArray(W.me.stories))
                        W.me.stories = [];
                    W.contacts.forEach(c => {
                        if (!Array.isArray(c.stories))
                            c.stories = []
                    }
                    );
                    W.lock = {
                        ...defLock(),
                        ...(W.lock || {})
                    };
                    if (!Array.isArray(W.lock.notifs))
                        W.lock.notifs = [];
                    W.notif = {
                        chat: '',
                        text: '',
                        delay: 3,
                        hold: false,
                        add: true,
                        ...(W.notif || {})
                    }
                }
                let lsRaw = null;
                try {
                    lsRaw = localStorage.getItem(KEY);
                    W = JSON.parse(lsRaw)
                } catch (e) {}
                if (W && W.idb && !Array.isArray(W.chats)) {
                    const ts = W._ts;
                    W = sample();
                    W.idb = 1;
                    W._ts = ts
                }
                if (!W || W.v !== 2 || !Array.isArray(W.chats))
                    W = sample();
                if (W.ui !== 4 && (!W.bg || W.bg.t === 'plain' || W.ui !== 3))
                    W.bg = {
                        t: 'wa'
                    };
                norm();
                const IDB = {
                    p: null,
                    open() {
                        return this.p || (this.p = new Promise( (res, rej) => {
                            if (!window.indexedDB)
                                return rej(0);
                            const r = indexedDB.open('pageitna', 1);
                            r.onupgradeneeded = () => r.result.createObjectStore('kv');
                            r.onsuccess = () => res(r.result);
                            r.onerror = () => rej(r.error)
                        }
                        ))
                    },
                    async get(k) {
                        const db = await this.open();
                        return new Promise( (res, rej) => {
                            const q = db.transaction('kv').objectStore('kv').get(k);
                            q.onsuccess = () => res(q.result);
                            q.onerror = () => rej(q.error)
                        }
                        )
                    },
                    async set(k, v) {
                        const db = await this.open();
                        return new Promise( (res, rej) => {
                            const tx = db.transaction('kv', 'readwrite');
                            tx.objectStore('kv').put(v, k);
                            tx.oncomplete = () => res();
                            tx.onerror = tx.onabort = () => rej(tx.error)
                        }
                        )
                    }
                };
                let sT = 0
                  , stReady = false
                  , stPend = false
                  , persisted = false;
                function writeNow() {
                    W._ts = Date.now();
                    const js = JSON.stringify(W);
                    let lsOk = true;
                    try {
                        localStorage.setItem(KEY, js)
                    } catch (e) {
                        lsOk = false;
                        try {
                            localStorage.setItem(KEY, JSON.stringify({
                                v: 2,
                                idb: 1,
                                _ts: W._ts
                            }))
                        } catch (_) {}
                    }
                    IDB.set(KEY, js).catch( () => {
                        if (!lsOk)
                            toast(t('tFull'))
                    }
                    );
                    if (GCID)
                        gdAuto();
                    if (!persisted && navigator.storage && navigator.storage.persist) {
                        persisted = true;
                        navigator.storage.persist().catch( () => {}
                        )
                    }
                }
                function save() {
                    if (!stReady) {
                        stPend = true;
                        return
                    }
                    clearTimeout(sT);
                    sT = setTimeout( () => {
                        sT = 0;
                        writeNow()
                    }
                    , 200)
                }
                addEventListener('pagehide', () => {
                    if (stReady && sT) {
                        clearTimeout(sT);
                        sT = 0;
                        writeNow()
                    }
                }
                );
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'hidden' && stReady && sT) {
                        clearTimeout(sT);
                        sT = 0;
                        writeNow()
                    }
                }
                );
                (async () => {
                    let d = null
                      , err = false;
                    try {
                        const raw = await IDB.get(KEY);
                        if (raw)
                            d = JSON.parse(raw)
                    } catch (e) {
                        err = true
                    }
                    const ok = d && d.v === 2 && Array.isArray(d.chats)
                      , lsTs = !lsRaw ? -1 : (W && W._ts != null ? +W._ts : Infinity);
                    if (ok && (W.idb || (+d._ts || 0) > lsTs)) {
                        W = d;
                        norm();
                        stReady = true;
                        try {
                            render()
                        } catch (e) {}
                        if (stPend)
                            save()
                    } else {
                        stReady = true;
                        if (!err && !W.idb)
                            writeNow();
                        else if (stPend)
                            save()
                    }
                }
                )();
                const C = id => W.contacts.find(c => c.id === id);
                const chatName = ch => ch.group ? ch.group.name : (C(ch.cid)?.name || t('noName'));
                const chatAv = ch => ch.group ? ch.group.avatar : C(ch.cid)?.avatar;
                const nowStr = () => {
                    const d = new Date();
                    return pad(d.getHours()) + (W.prefs.dot ? '.' : ':') + pad(d.getMinutes())
                }
                ;
                const okImg = s => typeof s === 'string' && s.startsWith('data:image/');
                const okCol = s => /^#[0-9a-f]{6}$/i.test(s || '');
                const lum = h => {
                    const n = parseInt(h.slice(1), 16)
                      , f = v => {
                        v /= 255;
                        return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
                    }
                    ;
                    return .2126 * f(n >> 16) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255)
                }
                ;
                function addMin(s, mins) {
                    const m = /(\d{1,2})([.:])(\d{2})/.exec(s || '');
                    const d = new Date();
                    let h = d.getHours()
                      , mi = d.getMinutes()
                      , sep = W.prefs.dot ? '.' : ':';
                    if (m) {
                        h = +m[1];
                        mi = +m[3];
                        sep = m[2]
                    }
                    const tot = (h * 60 + mi + mins) % 1440;
                    return pad(Math.floor(tot / 60)) + sep + pad(tot % 60)
                }

                /* ---------- ikon ---------- */
                const st2 = (w) => `fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
                const PH = 'M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.1.37 2.3.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z';
                const PH2 = 'M8.6 4.1 7 2.9c-.7-.5-1.6-.4-2.2.2L3.6 4.3c-.9 1-1.2 2.4-.7 3.6 2.4 5.9 6.9 10.6 12.8 13.1 1.3.5 2.7.2 3.7-.7l1.2-1.2c.6-.6.7-1.6.1-2.3l-1.4-1.7c-.6-.7-1.5-.9-2.3-.5l-1.7.8c-.4.2-.9.1-1.2-.2a15.6 15.6 0 0 1-3.6-3.9c-.2-.4-.2-.8.1-1.2l1-1.5c.5-.7.4-1.7-.2-2.3z';
                const I = {
                    chev: `<svg class="chev" viewBox="0 0 8 13"><path d="M1.5 1.5l5 5-5 5" ${st2(2)}/></svg>`,
                    back: `<svg viewBox="0 0 24 24"><path d="M14.8 4.8 7.6 12l7.2 7.2" ${st2(2.3)}/></svg>`,
                    more: `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>`,
                    camF: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8.5 4.5 7.3 6.2H4.8A2.3 2.3 0 0 0 2.5 8.5v9.2A2.3 2.3 0 0 0 4.8 20h14.4a2.3 2.3 0 0 0 2.3-2.3V8.5a2.3 2.3 0 0 0-2.3-2.3h-2.5l-1.2-1.7zM12 9a4.2 4.2 0 1 1 0 8.4A4.2 4.2 0 0 1 12 9zm0 2a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z" fill-rule="evenodd"/></svg>`,
                    plus: `<svg viewBox="0 0 24 24"><path d="M12 4.5v15M4.5 12h15" ${st2(2.1)}/></svg>`,
                    video: `<svg viewBox="0 0 24 24" ${st2(1.7)}><rect x="2.6" y="6.2" width="13.4" height="11.6" rx="3.2"/><path d="M16 10.3l3.9-2.5c.7-.4 1.5.1 1.5.9v6.6c0 .8-.8 1.3-1.5.9L16 13.7"/></svg>`,
                    phone: `<svg viewBox="0 0 24 24" ${st2(1.7)}><path d="${PH2}"/></svg>`,
                    cam: `<svg viewBox="0 0 24 24" ${st2(1.6)}><path d="M3 8.8a2.3 2.3 0 0 1 2.3-2.3h2l1.6-2.2h6.2l1.6 2.2h2a2.3 2.3 0 0 1 2.3 2.3v8.9a2.3 2.3 0 0 1-2.3 2.3H5.3A2.3 2.3 0 0 1 3 17.7z"/><circle cx="12" cy="13" r="3.7"/></svg>`,
                    playS: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.5 3.9v16.2c0 1 1 1.5 1.8 1L21 13c.7-.5.7-1.5 0-2L8.3 2.9c-.8-.5-1.8 0-1.8 1z"/></svg>`,
                    pauseS: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5.5" y="3.5" width="4.5" height="17" rx="1.4"/><rect x="14" y="3.5" width="4.5" height="17" rx="1.4"/></svg>`,
                    mic: `<svg viewBox="0 0 24 24" ${st2(1.6)}><rect x="8.8" y="3" width="6.4" height="11" rx="3.2"/><path d="M5.8 11a6.2 6.2 0 0 0 12.4 0M12 17.2V21"/></svg>`,
                    send: `<svg viewBox="0 0 24 24"><path d="M12 19V6m-6 6 6-6 6 6" ${st2(2.4)}/></svg>`,
                    sticker: `<svg viewBox="0 0 24 24" ${st2(1.6)}><path d="M13 20.2H8.6a4.8 4.8 0 0 1-4.8-4.8V8.6a4.8 4.8 0 0 1 4.8-4.8h6.8a4.8 4.8 0 0 1 4.8 4.8V13c0 1-.4 1.9-1.1 2.6l-4.5 4.5c-.7.7-1.6 1.1-2.6 1.1z"/><path d="M13 20.2v-2.4a4.8 4.8 0 0 1 4.8-4.8h2.4"/></svg>`,
                    kbd: `<svg viewBox="0 0 28 28" ${st2(1.8)}><rect x="2.5" y="7" width="23" height="14" rx="3.5"/><path d="M7 11.5h.01M11 11.5h.01M15 11.5h.01M19 11.5h.01M7 15.5h.01M11 15.5h.01M15 15.5h.01M19 15.5h.01M9.5 18.5h9" stroke-width="2.2"/></svg>`,
                    down: `<svg viewBox="0 0 24 24"><path d="M6 9.5l6 6 6-6" ${st2(2.4)}/></svg>`,
                    info: `<svg viewBox="0 0 24 24" ${st2(1.5)}><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r=".6"/></svg>`,
                    ban: `<svg viewBox="0 0 16 16" ${st2(1.5)}><circle cx="8" cy="8" r="6"/><path d="M3.8 12.2l8.4-8.4"/></svg>`,
                    check: `<svg class="ck" viewBox="0 0 20 16"><path d="M2 8.5 7.5 14 18 2" ${st2(2.4)}/></svg>`,
                    pck: `<svg viewBox="0 0 12 12"><path d="M2.5 6.3 5 8.7l4.6-5.2" ${st2(2)}/></svg>`,
                    lock: `<svg viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2h.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zm1.6 0h3.8V5a1.9 1.9 0 0 0-3.8 0z"/></svg>`,
                    pin: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.5 2.5 21.5 8.5l-1.4 1.4-1.2-.4-3.6 3.6.3 3.4-1.6 1.6-3.3-3.3-4.8 4.8-1.1-1.1 4.8-4.8-3.3-3.3L6.9 5.2l3.4.3 3.6-3.6-.4-1.2z"/></svg>`,
                    mute: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3a6 6 0 0 0-6 6v3.6L4.3 15.5c-.4.7.1 1.5.9 1.5h13.6c.8 0 1.3-.8.9-1.5L18 12.6V9a6 6 0 0 0-6-6zM9.5 18.5a2.5 2.5 0 0 0 5 0z"/><path d="M3.5 3.5l17 17" stroke="var(--bg)" stroke-width="3.6"/><path d="M3.5 3.5l17 17" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
                    pcam: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8.5 5 7.3 6.7H5A2 2 0 0 0 3 8.7v8.6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.7a2 2 0 0 0-2-2h-2.3L15.5 5zM12 9.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z"/></svg>`,
                    ploc: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5a7 7 0 0 0-7 7c0 5 7 12 7 12s7-7 7-12a7 7 0 0 0-7-7zm0 4.4a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2z" fill-rule="evenodd"/></svg>`,
                    ppoll: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="5" width="14" height="3.4" rx="1.7"/><rect x="4" y="10.3" width="9" height="3.4" rx="1.7"/><rect x="4" y="15.6" width="12" height="3.4" rx="1.7"/></svg>`,
                    sv: `<svg viewBox="0 0 24 24" ${st2(1.8)}><rect x="2.6" y="6.2" width="13.4" height="11.6" rx="3.2"/><path d="M16 10.3l3.9-2.5c.7-.4 1.5.1 1.5.9v6.6c0 .8-.8 1.3-1.5.9L16 13.7"/></svg>`,
                    sp: `<svg viewBox="0 0 24 24" ${st2(1.8)}><path d="${PH2}"/></svg>`,
                    qr: `<svg viewBox="0 0 24 24" ${st2(1.8)}><rect x="4" y="4" width="6" height="6" rx="1.2"/><rect x="14" y="4" width="6" height="6" rx="1.2"/><rect x="4" y="14" width="6" height="6" rx="1.2"/><path d="M14 14h2.2v2.2H14zM17.8 17.8H20V20h-2.2zM14 19.5h1.5M19.5 14v1.5"/></svg>`,
                    tStatus: `<svg viewBox="0 0 30 30" ${st2(1.9)}><circle cx="15" cy="15" r="11.5"/><circle cx="15" cy="15" r="7"/><path d="M5 25.5 3.5 27"/></svg>`,
                    tCalls: `<svg viewBox="0 0 24 24" ${st2(1.5)}><path d="${PH2}"/></svg>`,
                    tContacts: `<svg viewBox="0 0 32 30" ${st2(1.8)}><circle cx="16" cy="9" r="4.2"/><circle cx="7.2" cy="11.5" r="3.2"/><circle cx="24.8" cy="11.5" r="3.2"/><path d="M8.5 25c.4-5.2 3.2-8.2 7.5-8.2s7.1 3 7.5 8.2z"/><path d="M2 23.5c.3-3.6 2.3-5.7 5.3-5.7M30 23.5c-.3-3.6-2.3-5.7-5.3-5.7"/></svg>`,
                    tChats: `<svg viewBox="0 0 30 28" fill="currentColor"><path d="M12 3C6.5 3 2 6.6 2 11c0 2.5 1.4 4.7 3.6 6.2-.2 1.4-.9 2.8-2 3.6 2.4.1 4.4-.8 5.6-2 .9.2 1.8.3 2.8.3 5.5 0 10-3.6 10-8.1S17.5 3 12 3Z"/><path d="M24.4 10.6c.4.8.6 1.6.6 2.5 0 4.9-4.9 8.8-11 8.8h-.6c1.6 1.5 4 2.4 6.6 2.4.9 0 1.7-.1 2.5-.3 1 1 2.8 1.8 4.9 1.7-1-.7-1.6-1.9-1.7-3.1 1.9-1.2 3.3-3.1 3.3-5.3 0-2.8-1.8-5.2-4.6-6.7Z" opacity=".8"/></svg>`,
                    x: `<svg viewBox="0 0 24 24" ${st2(2.2)}><path d="M6 6l12 12M18 6 6 18"/></svg>`,
                    palette: `<svg viewBox="0 0 24 24" ${st2(1.8)}><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1-1.6-1-2.6 0-.9.7-1.5 1.6-1.5h2.3a3.8 3.8 0 0 0 3.8-3.8C20.5 6.6 16.7 3.5 12 3.5z"/><circle cx="7.8" cy="11" r="1.1" fill="currentColor"/><circle cx="10.5" cy="7.4" r="1.1" fill="currentColor"/><circle cx="15" cy="7.6" r="1.1" fill="currentColor"/></svg>`,
                    pen: `<svg viewBox="0 0 24 24" ${st2(1.8)}><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>`,
                    eye: `<svg viewBox="0 0 24 24" ${st2(1.8)}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>`,
                    play: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.8v14.4c0 .8.9 1.3 1.6.9l11.3-7.2c.6-.4.6-1.3 0-1.7L8.6 3.9C7.9 3.5 7 4 7 4.8z"/></svg>`,
                    pause: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4.5" width="4" height="15" rx="1.3"/><rect x="14" y="4.5" width="4" height="15" rx="1.3"/></svg>`,
                    micF: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="8.5" y="2.5" width="7" height="12" rx="3.5"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
                    trash: `<svg viewBox="0 0 24 24" ${st2(1.8)}><path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l1 12.2c.1 1 .9 1.8 1.9 1.8h5.2c1 0 1.8-.8 1.9-1.8L17.5 7"/></svg>`,
                    repost: `<svg viewBox="0 0 24 24" ${st2(2)}><path d="M5 11V9a3 3 0 0 1 3-3h11m0 0-3-3m3 3-3 3M19 13v2a3 3 0 0 1-3 3H5m0 0 3 3m-3-3 3-3"/></svg>`,
                    heart: `<svg viewBox="0 0 24 24" ${st2(1.9)}><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/></svg>`,
                    heartF: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.5s-8-4.9-8-10.6A4.6 4.6 0 0 1 12 7.1a4.6 4.6 0 0 1 8 2.8c0 5.7-8 10.6-8 10.6z"/></svg>`,
                    vmute: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
                    doc: `<svg class="di" viewBox="0 0 32 40"><path d="M4 1h17l10 10v26a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2z" fill="#e94b3c"/><path d="M21 1v8a2 2 0 0 0 2 2h8z" fill="#f4a59c"/><text x="16" y="31" font-size="8" font-weight="700" fill="#fff" text-anchor="middle" font-family="system-ui,sans-serif">PDF</text></svg>`,
                    bub: `<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 4C7 4 3 7.2 3 11.2c0 2.2 1.2 4.2 3.2 5.5-.2 1.2-.8 2.4-1.8 3.1 2.1.1 3.9-.7 4.9-1.8.9.2 1.8.3 2.7.3 5 0 9-3.2 9-7.1S17 4 12 4z"/></svg>`,
                    flash: `<svg viewBox="0 0 24 24" fill="#fff"><path d="M8 2.5h8v2.8l-2 3v12.2a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V8.3l-2-3z"/><circle cx="12" cy="12.5" r="1" fill="#000" opacity=".35"/></svg>`
                };
                const SIC = {
                    starred: ['#ffcc00', '<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z"/></svg>'],
                    linked: ['#30b0c7', '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round"><rect x="5" y="5.5" width="14" height="10" rx="1.5"/><path d="M3 18.5h18" stroke-linecap="round"/></svg>'],
                    account: ['#0a84ff', '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16.5 6.5l2.5 2.5M14 9l2 2"/></svg>'],
                    privacy: ['#30b0c7', '<svg viewBox="0 0 16 16" fill="#fff"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2h.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zm1.6 0h3.8V5a1.9 1.9 0 0 0-3.8 0z"/></svg>'],
                    chats: ['#34c759', I.bub],
                    notif: ['#ff3b30', '<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 3.5a5.5 5.5 0 0 0-5.5 5.5v3.4L5 15c-.3.6.1 1.3.8 1.3h12.4c.7 0 1.1-.7.8-1.3l-1.5-2.6V9A5.5 5.5 0 0 0 12 3.5zM9.8 18a2.2 2.2 0 0 0 4.4 0z"/></svg>'],
                    storage: ['#34c759', '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4v15M4.5 15.5 8 19l3.5-3.5M16 20V5M12.5 8.5 16 5l3.5 3.5"/></svg>'],
                    lang: ['#0a84ff', '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.5 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.5-3.6-8.5S9.5 6.1 12 3.5z"/></svg>'],
                    help: ['#0a84ff', '<svg viewBox="0 0 24 24" fill="#fff"><circle cx="12" cy="7.3" r="1.7"/><rect x="10.6" y="10" width="2.8" height="8" rx="1.4"/></svg>'],
                    invite: ['#ff2d55', '<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/></svg>']
                };
                const AI = {
                    foto: `<svg viewBox="0 0 30 30"><rect x="6" y="4" width="21" height="17" rx="3" fill="#7fb6ff"/><rect x="3" y="8" width="21" height="17" rx="3" fill="#1f7aec"/><circle cx="10" cy="14" r="2.3" fill="#fff"/><path d="M5 23l6-6 4 4 3-3 6 5z" fill="#fff"/></svg>`,
                    kamera: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8.5 5 7.3 6.7H5A2 2 0 0 0 3 8.7v8.6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.7a2 2 0 0 0-2-2h-2.3L15.5 5zM12 9.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z"/></svg>`,
                    lokasi: `<svg viewBox="0 0 24 24"><path d="M12 2.5a7 7 0 0 0-7 7c0 5 7 12 7 12s7-7 7-12a7 7 0 0 0-7-7z" fill="#34c759"/><circle cx="12" cy="9.5" r="2.6" fill="#fff"/></svg>`,
                    kontak: `<svg viewBox="0 0 24 24" fill="none" stroke="#8e8e93" stroke-width="1.8"><circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="10" r="3.2"/><path d="M6.2 18.4c1.2-2.3 3.3-3.6 5.8-3.6s4.6 1.3 5.8 3.6"/></svg>`,
                    dokumen: `<svg viewBox="0 0 24 24"><path d="M6 2.5h8l5 5v13a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20.5v-16.5a1.5 1.5 0 0 1 1-1.5z" fill="#3d8fe8"/><path d="M14 2.5v5h5" fill="#9cc6f5"/></svg>`,
                    polling: `<svg viewBox="0 0 24 24" fill="#f6b73c"><rect x="4" y="5" width="14" height="4" rx="2"/><rect x="4" y="10.5" width="9" height="4" rx="2"/><rect x="4" y="16" width="12" height="4" rx="2"/></svg>`,
                    tanggal: `<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="16" rx="3" fill="#ff3b30"/><rect x="5" y="9" width="14" height="9.5" rx="1.5" fill="#fff"/><path d="M8 3v3M16 3v3" stroke="#ff3b30" stroke-width="2" stroke-linecap="round"/><path d="M8 12h1M11.5 12h1M15 12h1M8 15h1M11.5 15h1" stroke="#ff3b30" stroke-width="1.8" stroke-linecap="round"/></svg>`,
                    info: `<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="7" fill="#f2c94c"/><path d="M12 10.5v5" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="8" r="1.3" fill="#fff"/></svg>`,
                    enkripsi: `<svg viewBox="0 0 16 16" fill="#8e8e93"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2h.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zm1.6 0h3.8V5a1.9 1.9 0 0 0-3.8 0z"/></svg>`,
                    dihapus: `<svg viewBox="0 0 16 16" fill="none" stroke="#8e8e93" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="8" r="6"/><path d="M3.8 12.2l8.4-8.4"/></svg>`,
                    panggilan: `<svg viewBox="0 0 24 24" fill="#34c759"><path d="${PH2}"/></svg>`,
                    voice: `<svg viewBox="0 0 24 24"><rect x="8.5" y="2.5" width="7" height="12" rx="3.5" fill="#ff9500"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="#ff9500" stroke-width="2" stroke-linecap="round"/></svg>`,
                    sekali: `<svg viewBox="0 0 24 24" fill="none" stroke="#1daa61" stroke-width="2.2" stroke-linecap="round"><path d="M12 3a9 9 0 1 1-8.2 5.3"/><path d="M4.8 6.1l.01 0M6.6 4.3l.01 0M8.9 3.3l.01 0" stroke-width="2.2"/><path d="M10.4 9.3 12.6 8v8.2"/></svg>`,
                    bulat: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#af52de"/><path d="M10 8.6v6.8l5.6-3.4z" fill="#fff"/></svg>`,
                    unread: `<svg viewBox="0 0 24 24"><rect x="1.5" y="8.5" width="21" height="7" rx="1.5" fill="#8e8e93" opacity=".35"/><path d="M7 12h10" stroke="#636366" stroke-width="2" stroke-linecap="round"/></svg>`
                };
                const tick = s => s === 'sent' ? `<svg class="tk" viewBox="0 0 17 12"><path d="M4.5 6.2 7.2 8.8 13.2 2.6" ${st2(1.5)}/></svg>` : `<svg class="tk${s === 'read' ? ' rd' : ''}" viewBox="0 0 17 12"><path d="M1 6.2 3.7 8.8 9.7 2.6M7.4 8.2l.6.6 6-6.2" ${st2(1.5)}/></svg>`;
                const TAIL = '<i class="tl" aria-hidden="true"></i>';
                const AVU = '<svg viewBox="0 0 100 100"><circle cx="50.5" cy="40.4" r="19.3" fill="#818896"/><circle cx="50" cy="106.7" r="42" fill="#818896"/></svg>';
                const AVG = '<svg viewBox="0 0 100 100" fill="#818896"><circle cx="25" cy="46" r="10" opacity=".75"/><circle cx="75" cy="46" r="10" opacity=".75"/><circle cx="25" cy="96" r="23" opacity=".75"/><circle cx="75" cy="96" r="23" opacity=".75"/><circle cx="50" cy="39" r="14"/><circle cx="50" cy="104" r="33"/></svg>';
                function av(src, s, g, cls='') {
                    return okImg(src) ? `<img class="av ${cls}" src="${src}" style="width:${s}px;height:${s}px" alt="">` : `<span class="av df ${cls}" style="width:${s}px;height:${s}px">${g ? AVG : AVU}</span>`
                }
                const WAWP = {
                    light: 'data:image/webp;base64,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',
                    dark: 'data:image/webp;base64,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'
                };
                const dood = c => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="20" cy="22" r="7"/><path d="M58 15l7 11H51z"/><path d="M100 26c-7-5-9-9-6-12 2-2 5-1 6 1 1-2 4-3 6-1 3 3 1 7-6 12z"/><rect x="12" y="68" width="18" height="13" rx="3"/><path d="M52 66q7-7 14 0t14 0"/><circle cx="102" cy="76" r="3"/><path d="M38 103l6 6 10-12"/><path d="M86 104h14M93 97v14"/></svg>`)}")`;
                const wpStyle = document.createElement('style');
                document.head.append(wpStyle);
                let wpKey = null;
                const imgFor = m => m === 'dark' ? (okImg(W.bgImgD) ? W.bgImgD : W.bgImg) : W.bgImg;
                const curMode = () => wa.hasAttribute('data-dark') ? 'dark' : 'light';
                const curBg = () => (curMode() === 'dark' ? W.bgD : W.bg) || {
                    t: 'wa'
                };
                function wpRules() {
                    const L = W.bgImg || ''
                      , D = W.bgImgD || ''
                      , k = L.length + ':' + D.length + ':' + L.slice(-40) + D.slice(-40);
                    if (wpKey === k)
                        return;
                    wpKey = k;
                    const iL = imgFor('light')
                      , iD = imgFor('dark')
                      , ib = u => `background-image:url("${u}");background-size:cover;background-position:center`;
                    wpStyle.textContent = `#wa .wpw,#wa .wpwl{background-image:url("${WAWP.light}");background-size:cover;background-position:center top}#wa[data-dark] .wpw,#wa .wpwd{background-image:url("${WAWP.dark}");background-size:cover;background-position:center top}` + (okImg(iL) ? `#wa .wpi,#wa .wpil{${ib(iL)}}` : '') + (okImg(iD) ? `#wa[data-dark] .wpi,#wa .wpid{${ib(iD)}}` : '')
                }
                const bgCls = (b, m) => {
                    m = m || curMode();
                    b = b || {
                        t: 'wa'
                    };
                    return b.t === 'wa' ? 'wpw' : (b.t === 'img' && okImg(imgFor(m)) ? 'wpi' : '')
                }
                ;
                function bgCss(b, m) {
                    m = m || curMode();
                    b = b || {
                        t: 'wa'
                    };
                    if (b.t === 'wa')
                        return 'background-color:var(--cb)';
                    if (b.t === 'color' && okCol(b.c))
                        return 'background:' + b.c;
                    if (b.t === 'img' && okImg(imgFor(m)))
                        return 'background-color:var(--cb)';
                    if (b.t === 'doodle')
                        return `background-color:var(--cb);background-image:${dood(wa.hasAttribute('data-dark') ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.07)')};background-size:150px`;
                    return 'background:var(--cb)'
                }
                function readImg(file, max, png) {
                    return new Promise( (res, rej) => {
                        const u = URL.createObjectURL(file)
                          , im = new Image();
                        im.onload = () => {
                            const r = Math.min(1, max / Math.max(im.width, im.height))
                              , c = document.createElement('canvas');
                            c.width = Math.round(im.width * r);
                            c.height = Math.round(im.height * r);
                            c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
                            URL.revokeObjectURL(u);
                            res({
                                src: png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', .85),
                                w: c.width,
                                h: c.height
                            })
                        }
                        ;
                        im.onerror = rej;
                        im.src = u
                    }
                    )
                }

                /* ---------- peta ala Apple Maps ---------- */
                function rng(seed) {
                    let a = (seed | 0) || 1;
                    return () => {
                        a = a + 0x6D2B79F5 | 0;
                        let x = Math.imul(a ^ a >>> 15, 1 | a);
                        x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x;
                        return ((x ^ x >>> 14) >>> 0) / 4294967296
                    }
                }
                function mapSVG(seed, dk, pin) {
                    const r = rng(seed)
                      , f = v => v.toFixed(1)
                      , P = dk ? {
                        land: '#26272b',
                        blk: '#2e2f33',
                        park: '#26382b',
                        water: '#1c3048',
                        road: '#45464b',
                        edge: '#1f2023',
                        main: '#8a7438',
                        mainE: '#5a4b22'
                    } : {
                        land: '#f5f2eb',
                        blk: '#ece8df',
                        park: '#cde9b9',
                        water: '#a8d4f5',
                        road: '#ffffff',
                        edge: '#dfd9cc',
                        main: '#fcd66a',
                        mainE: '#e9bb45'
                    };
                    let s = `<svg viewBox="0 0 300 180" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="300" height="180" fill="${P.land}"/>`;
                    for (let i = 0; i < 9; i++)
                        s += `<rect x="${f(r() * 300 - 20)}" y="${f(r() * 180 - 15)}" width="${f(30 + r() * 50)}" height="${f(20 + r() * 40)}" rx="3" fill="${P.blk}"/>`;
                    s += `<rect x="${f(r() * 200)}" y="${f(r() * 110)}" width="${f(60 + r() * 40)}" height="${f(40 + r() * 30)}" rx="12" fill="${P.park}"/>`;
                    const wy = r() * 180;
                    s += `<path d="M-10 ${f(wy)} C 80 ${f(wy - 40 + r() * 80)}, 200 ${f(wy - 40 + r() * 80)}, 310 ${f(r() * 180)}" stroke="${P.water}" stroke-width="${f(14 + r() * 10)}" fill="none"/>`;
                    const ang = f(r() * 30 - 15);
                    let g = '';
                    for (let x = -60; x < 380; x += 38 + r() * 20)
                        g += `M${f(x)} -80V260`;
                    for (let y = -60; y < 260; y += 34 + r() * 18)
                        g += `M-80 ${f(y)}H380`;
                    s += `<g transform="rotate(${ang} 150 90)" fill="none"><path d="${g}" stroke="${P.edge}" stroke-width="6"/><path d="${g}" stroke="${P.road}" stroke-width="4"/></g>`;
                    const m = `M-10 ${f(40 + r() * 100)} Q150 ${f(r() * 180)} 310 ${f(40 + r() * 100)}`;
                    s += `<path d="${m}" stroke="${P.mainE}" stroke-width="10" fill="none"/><path d="${m}" stroke="${P.main}" stroke-width="7.5" fill="none"/>`;
                    if (pin === 'red')
                        s += `<g transform="translate(150 82)"><ellipse cx="0" cy="22" rx="4" ry="1.6" fill="#000" opacity=".25"/><path d="M0 12v9" stroke="#c9281b" stroke-width="2.4" stroke-linecap="round"/><circle r="12" fill="#ff3b30" stroke="#fff" stroke-width="2.6"/><circle r="4.2" fill="#fff"/></g>`;
                    if (pin === 'blue')
                        s += `<circle cx="150" cy="90" r="30" fill="#0a84ff" opacity=".16"/><circle cx="150" cy="90" r="9" fill="#0a84ff" stroke="#fff" stroke-width="3.5"/>`;
                    return s + '</svg>'
                }
                const PLACES = [['Kos Melati', 'Jl. Melati No. 3B, Yogyakarta'], ['Warung Bu Sri', 'Jl. Kaliurang Km 5, Sleman'], ['Stasiun Tugu', 'Jl. Pasar Kembang, Yogyakarta']];

                /* ---------- shell & transisi ---------- */
                const wa = $('#wa')
                  , stage = $('#stage')
                  , ftab = $('#ftab');
                let bgEdit = null
                  , nav = {
                    tab: 'chats',
                    stack: [],
                    flt: 'all'
                }
                  , sender = 'out'
                  , curPage = null
                  , R = null
                  , panel = null
                  , newId = null
                  , bnT = 0
                  , bnH = 0;
                const drafts = {};
                const TABS = ['status', 'calls', 'contacts', 'chats', 'settings'];
                const mql = matchMedia('(prefers-color-scheme: dark)');
                const isDark = () => W.theme === 'dark' || (W.theme === 'auto' && mql.matches);
                function paintChrome() {
                    const on = isWA()
                      , c = on ? (isDark() ? '#161618' : '#f6f6f6') : '';
                    document.documentElement.style.overflow = on ? 'hidden' : '';
                    document.documentElement.style.overscrollBehavior = on ? 'none' : '';
                    document.body.style.overscrollBehavior = on ? 'none' : '';
                    document.body.style.overflow = on ? 'hidden' : '';
                    Object.assign(document.body.style, on ? {
                        position: 'fixed',
                        left: '0',
                        right: '0',
                        top: '0',
                        width: '100%'
                    } : {
                        position: '',
                        left: '',
                        right: '',
                        top: '',
                        width: ''
                    });
                    document.body.style.background = c;
                    $('#v-wa').style.background = c;
                    let m = document.querySelector('meta[name=theme-color]');
                    if (!m) {
                        m = document.createElement('meta');
                        m.name = 'theme-color';
                        document.head.append(m)
                    }
                    m.content = c || '#ffffff'
                }
                function theme() {
                    wpRules();
                    paintChrome();
                    const dk = isDark()
                      , S = (k, v) => wa.style.setProperty(k, v);
                    S('--fs', (+W.prefs.fs || 16.5) + 'px');
                    S('--fsk', ((+W.prefs.fs || 16.5) / 16.5).toFixed(3));
                    wa.toggleAttribute('data-dark', dk);
                    wa.toggleAttribute('data-sq', W.prefs.shape === 'classic');
                    wa.setAttribute('lang', W.lang);
                    const wb = W.prefs.bubble;
                    if (wb === 'wa' || wb === 'wac') {
                        const cl = wb === 'wac';
                        wa.setAttribute('data-wa', '');
                        S('--out', dk ? '#144d37' : (cl ? '#dcf8c6' : '#d9fdd3'));
                        S('--out2', dk ? '#21c063' : '#1daa61');
                        S('--outink', dk ? '#e9edef' : '#111b21');
                        S('--ometa', dk ? 'rgba(233,237,239,.6)' : 'rgba(17,27,33,.5)');
                        S('--rd', '#53bdeb');
                        S('--in', dk ? '#242626' : '#fff');
                        S('--cb', dk ? '#000000' : (cl ? '#ece5dd' : '#f4f1ec'));
                        return
                    }
                    wa.removeAttribute('data-wa');
                    wa.style.removeProperty('--in');
                    wa.style.removeProperty('--cb');
                    const b = okCol(W.prefs.bubble) ? W.prefs.bubble : '#3b67e0'
                      , light = lum(b) > .45;
                    S('--out', b);
                    S('--out2', light ? '#1f7aec' : b);
                    S('--outink', light ? '#111' : '#fff');
                    S('--ometa', light ? 'rgba(0,0,0,.45)' : 'rgba(255,255,255,.72)');
                    S('--rd', light ? '#34b7f1' : '#bfe3ff')
                }
                wa.addEventListener('scroll', () => {
                    if (wa.scrollTop)
                        wa.scrollTop = 0
                }
                );
                stage.addEventListener('scroll', () => {
                    if (stage.scrollTop)
                        stage.scrollTop = 0
                }
                );
                mql.addEventListener && mql.addEventListener('change', () => {
                    if (W.theme === 'auto')
                        render()
                }
                );
                const EASE = 'cubic-bezier(.32,.72,0,1)';
                function mount(html, anim, cls='') {
                    const el = document.createElement('div');
                    el.className = 'pg ' + cls;
                    el.innerHTML = html;
                    const old = curPage;
                    curPage = el;
                    stage.querySelectorAll('.pg').forEach(x => {
                        if (x !== old)
                            x.remove()
                    }
                    );
                    if (!old || !anim || RM()) {
                        stage.append(el);
                        old && old.remove();
                        return el
                    }
                    const o = {
                        duration: 500,
                        easing: EASE
                    };
                    if (anim === 'push') {
                        stage.append(el);
                        el.animate([{
                            transform: 'translate3d(100%,0,0)'
                        }, {
                            transform: 'translate3d(0,0,0)'
                        }], o);
                        old.animate([{
                            transform: 'translate3d(0,0,0)',
                            opacity: 1
                        }, {
                            transform: 'translate3d(-25%,0,0)',
                            opacity: .75
                        }], o).onfinish = () => old.remove()
                    } else if (anim === 'pop') {
                        stage.insertBefore(el, old);
                        old.style.zIndex = 2;
                        el.animate([{
                            transform: 'translate3d(-25%,0,0)',
                            opacity: .75
                        }, {
                            transform: 'translate3d(0,0,0)',
                            opacity: 1
                        }], o);
                        old.animate([{
                            transform: 'translate3d(0,0,0)'
                        }, {
                            transform: 'translate3d(100%,0,0)'
                        }], o).onfinish = () => old.remove()
                    } else {
                        stage.append(el);
                        el.animate([{
                            opacity: 0
                        }, {
                            opacity: 1
                        }], {
                            duration: 200,
                            easing: 'ease-out'
                        }).onfinish = () => old.remove()
                    }
                    return el
                }
                function paintTab() {
                    const show = !nav.stack.length
                      , i = TABS.indexOf(nav.tab)
                      , tot = W.chats.reduce( (a, c) => a + (+c.unread || 0), 0);
                    if (!ftab.firstChild)
                        ftab.innerHTML = `<span class="ind"></span>` + TABS.map(k => `<button data-tab="${k}"></button>`).join('');
                    const lab = {
                        status: t('tabStatus'),
                        calls: t('tabCalls'),
                        contacts: t('tabContacts'),
                        chats: t('tabChats'),
                        settings: t('tabSettings')
                    };
                    const bs = ftab.querySelectorAll('button');
                    const ic = [I.tStatus, I.tCalls, I.tContacts, I.tChats + (tot ? `<span class="cnt">${tot > 99 ? '99+' : tot}</span>` : ''), av(W.me.avatar, 31)];
                    bs.forEach( (b, j) => {
                        b.innerHTML = ic[j];
                        b.setAttribute('aria-label', lab[TABS[j]]);
                        b.setAttribute('aria-current', j === i ? 'page' : 'false')
                    }
                    );
                    ftab.querySelector('.ind').style.transform = `translateX(${i * 100}%)`;
                    ftab.classList.toggle('hide', !show)
                }
                function render(anim) {
                    openRow = null;
                    rs = null;
                    stopVoice();
                    if (REC)
                        stopRec(false);
                    W.contacts.forEach(c => {
                        if (!Array.isArray(c.stories))
                            c.stories = []
                    }
                    );
                    if (!Array.isArray(W.me.stories))
                        W.me.stories = [];
                    theme();
                    const top = nav.stack.at(-1);
                    panel = null;
                    if (top && top.p === 'room') {
                        const ch = cur();
                        if (!ch) {
                            nav.stack.pop();
                            return render(anim)
                        }
                        R = mount(roomHTML(ch), anim, 'room');
                        paintFrame();
                        bindRoom(ch, false)
                    } else {
                        R = null;
                        mount(top ? subHTML(top.p) : tabHTML(nav.tab, false), anim)
                    }
                    paintTab();
                    paintLock()
                }
                const cur = () => W.chats.find(c => c.id === nav.stack.at(-1)?.id);

                /* ---------- daftar ---------- */
                const tsOf = m => {
                    const r = /(\d{1,2})[.:](\d{2})/.exec(m && m.time || '');
                    if (!r)
                        return null;
                    const base = (+r[1]) * 3600 + (+r[2]) * 60;
                    return m.ts != null && Math.floor(m.ts / 60) === Math.floor(base / 60) ? m.ts : base
                }
                ;
                const fmtTs = ts => {
                    ts = ((Math.round(ts) % 86400) + 86400) % 86400;
                    return pad(Math.floor(ts / 3600)) + (W.prefs.dot ? '.' : ':') + pad(Math.floor(ts % 3600 / 60))
                }
                ;
                const rnd = (a, b) => a + Math.random() * (b - a);
                function nextTime(ch, ex) {
                    const mode = W.prefs.clk || 'auto'
                      , d = new Date()
                      , now = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
                    if (mode === 'now')
                        return {
                            time: fmtTs(now),
                            ts: now
                        };
                    let last = null;
                    for (let i = ch.msgs.length - 1; i >= 0; i--) {
                        const m = ch.msgs[i];
                        if (!m.type && m.time) {
                            last = m;
                            break
                        }
                    }
                    if (!last)
                        return {
                            time: fmtTs(now),
                            ts: now
                        };
                    const base = tsOf(last);
                    if (mode === 'same' || base == null)
                        return {
                            time: last.time,
                            ts: base
                        };
                    const side = sender === 'out' ? 'out' : 'in'
                      , who = side === 'out' || !ch.group ? null : sender
                      , same = last.side === side && (last.from || null) === who;
                    const len = String((ex && ex.text) || '').length;
                    let gap = same ? rnd(3, 20) : rnd(12, 65);
                    gap += Math.min(40, len * .3);
                    if (ex && (ex.kind || ex.img))
                        gap += rnd(5, 25);
                    const ts = base + gap;
                    return {
                        time: fmtTs(ts),
                        ts: ts % 86400
                    }
                }
                const lastTime = ch => {
                    for (let i = ch.msgs.length - 1; i >= 0; i--)
                        if (ch.msgs[i].time)
                            return ch.msgs[i].time;
                    return ''
                }
                ;
                const PLAYI = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>'
                  , VCAMI = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="2" y="6" width="13.5" height="12" rx="3"/><path d="M17 10.2l4.2-2.6a.6.6 0 0 1 .9.5v7.8a.6.6 0 0 1-.9.5L17 13.8z"/></svg>'
                  , DLI = '<svg class="di" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12M6.5 11L12 16.5 17.5 11M5 20h14"/></svg><svg class="sp" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 1-9 9"/></svg>';
                const fszOf = m => m.fsz || (m.vid ? '4,2 MB' : (Array.isArray(m.imgs) && m.imgs.length > 1 ? (m.imgs.length + (parseInt(m.more) || 0)) * 1.1 : 1.2).toLocaleString('id-ID', {
                    maximumFractionDigits: 1
                }) + (m.vid ? '' : ' MB'));
                const dlBtn = m => `<button type="button" class="dlb" data-dl aria-label="${esc(t('download'))}">${DLI}<span>${esc(fszOf(m))}</span></button>`;
                function msgLabel(m) {
                    if (m.del)
                        return I.ban + (m.side === 'out' ? t('youDel') : t('del'));
                    if (m.kind === 'sticker')
                        return I.pcam + t('sticker');
                    if (okImg(m.img))
                        return (m.vid ? I.sv : I.pcam) + esc(m.text || t(m.vid ? 'video' : 'photo'));
                    if (m.kind === 'doc')
                        return esc(m.doc?.name || t('docu'));
                    if (m.kind === 'once') {
                        const o = m.once || {};
                        return ONCEI + esc(o.opened ? t('onceOpened') : t(o.v ? 'onceV' : 'onceP'))
                    }
                    if (m.kind === 'loc') {
                        const l = m.loc || {};
                        return I.ploc + (l.live ? t('live') : esc(l.name || t('loc')))
                    }
                    if (m.kind === 'call') {
                        const c = m.call || {};
                        return (c.video ? I.sv : I.sp) + esc(callTitle(c))
                    }
                    if (m.kind === 'voice')
                        return I.micF + esc(m.voice?.dur || '0:00');
                    if (m.kind === 'vnote')
                        return I.sv + esc(t('videoNote'));
                    if (m.kind === 'card')
                        return t('contact') + ': ' + esc(m.card?.name || '');
                    if (m.kind === 'poll')
                        return I.ppoll + esc(m.poll?.q || t('poll'));
                    return esc(m.text)
                }
                function preview(ch) {
                    const m = [...ch.msgs].reverse().find(x => !['date', 'e2e', 'unread'].includes(x.type));
                    if (!m)
                        return '';
                    if (m.type)
                        return esc(m.text);
                    if (m.side === 'out')
                        return (m.del ? '' : tick(m.st)) + msgLabel(m);
                    const who = ch.group ? C(m.from)?.name : '';
                    return (who ? `<b>${esc(who)}:</b> ` : '') + msgLabel(m)
                }
                function bkNudge() {
                    const gs = gdState()
                      , x = `<button class="bkx" data-act="bksnooze" aria-label="${esc(t('close'))}">${I.x || '×'}</button>`
                      , sn = (+W.bkSnooze || 0) > Date.now();
                    if (GCID && gs.on) {
                        if (GD.ok() || !gdDirty())
                            return '';
                        return `<div class="bkn"><span class="bkt"><b>${esc(t('gdNudgeT'))}</b><small>${esc(t('gdNudgeS'))}</small></span><button class="bkb" data-act="gdsync">${esc(t('gdSync'))}</button></div>`
                    }
                    if (GCID) {
                        const n2 = W.chats.reduce( (a, c) => a + c.msgs.length, 0);
                        if (n2 < 3 || sn)
                            return '';
                        return `<div class="bkn"><span class="bkt"><b>${esc(t('gdLoginT'))}</b><small>${esc(t('gdLoginS'))}</small></span><button class="bkb" data-act="gdon">${esc(t('gdIn'))}</button>${x}</div>`
                    }
                    const n = W.chats.reduce( (a, c) => a + c.msgs.filter(m => !m.type).length, 0)
                      , now = Date.now();
                    if (n < 8 || now - (+W.lastBk || 0) < 7 * 864e5 || (+W.bkSnooze || 0) > now)
                        return '';
                    return `<div class="bkn"><span class="bkt"><b>${esc(t('bkT'))}</b><small>${esc(t('bkS'))}</small></span><button class="bkb" data-act="backup">${esc(t('bkBtn'))}</button><button class="bkx" data-act="bksnooze" aria-label="${esc(t('close'))}">${I.x || '×'}</button></div>`
                }
                function chatRow(ch, i, an) {
                    const u = +ch.unread || 0;
                    return `<div class="swc" data-cid="${ch.id}"><span class="swa swl"><button type="button" data-act="pinchat" data-id="${ch.id}">${I.pin}<span>${ch.pin ? t('unpinL') : t('pinL')}</span></button></span><span class="swa swrr"><button type="button" data-act="delchat" data-id="${ch.id}">${I.trash}<span>${t('delete')}</span></button></span><button class="row cr${an ? ' fu' : ''}" style="--i:${i}" data-act="open" data-id="${ch.id}">${av(chatAv(ch), 58, !!ch.group)}<span class="rb"><span class="rc"><span class="cn">${esc(chatName(ch))}</span><span class="pv2">${preview(ch)}</span></span><span class="rm"><time class="${u ? 'un' : ''}">${esc(ch.when || lastTime(ch))}</time><span class="ri">${ch.pin ? I.pin : ''}${ch.mute ? I.mute : ''}${u ? `<i class="bd">${u}</i>` : ''}</span></span></span></button></div>`
                }
                const sorted = () => [...W.contacts].sort( (a, b) => a.name.localeCompare(b.name, 'id'));
                function callRow(k, i, an) {
                    const c = C(k.cid)
                      , miss = k.dir === 'missed'
                      , lab = {
                        in: t('cIn'),
                        out: t('cOut'),
                        missed: t('cMissed')
                    }[k.dir] || '';
                    return `<button class="row${an ? ' fu' : ''}" style="--i:${i}" data-act="call" data-id="${k.id}">${av(c?.avatar, 44)}<span class="rb"><span class="rc"><span class="cn${miss ? ' red' : ''}">${esc(c?.name || t('unknown'))}</span><span class="pv">${k.video ? I.sv : I.sp}${lab}</span></span><span class="pv">${esc(k.when)}</span><span class="ii">${I.info}</span></span></button>`
                }
                const cell = (ttl, p, val) => `<button class="row" data-act="sub" data-p="${p}"><span class="rb"><span class="nm">${ttl}</span>${val ? `<span class="pv">${val}</span>` : ''}${I.chev}</span></button>`;
                const top3 = (ttl, l='', r='') => `<div class="top"><span class="l">${l}</span><h1>${ttl}</h1><span class="r">${r}</span></div>`;
                const SR = (k, label, act, p, val) => `<button class="row" data-act="${act}"${p ? ` data-p="${p}"` : ''}><span class="sic" style="background:${SIC[k][0]}">${SIC[k][1]}</span><span class="rb"><span class="nm">${label}</span>${val ? `<span class="pv">${val}</span>` : ''}${I.chev}</span></button>`;
                const LANGN = {
                    id: 'Bahasa Indonesia',
                    en: 'English'
                };
                function tabHTML(tab, an) {
                    const fu = i => an ? ` fu" style="--i:${i}` : '';
                    if (tab === 'chats') {
                        const un = W.chats.filter(c => +c.unread > 0).length
                          , f = nav.flt;
                        let list = [...W.chats].sort( (a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0));
                        if (f === 'unread')
                            list = list.filter(c => +c.unread > 0);
                        if (f === 'fav')
                            list = list.filter(c => c.fav);
                        if (f === 'group')
                            list = list.filter(c => c.group);
                        return `${top3(t('tabChats'), `<button class="gb" data-act="more" aria-label="Menu">${I.more}</button>`, `<button class="gb" data-act="mystatus" aria-label="${t('aKamera')}">${I.camF}</button><button class="gb dk" data-act="compose" aria-label="${t('newChat')}">${I.plus}</button>`)}<div class="sc"><div class="flt">${[['all', t('all')], ['unread', t('unread'), un], ['fav', t('fav')], ['group', t('groups')]].map( ([k,l,n]) => `<button data-flt="${k}" class="${f === k ? 'on' : ''}">${l}${n ? `<small>${n}</small>` : ''}</button>`).join('')}</div>${bkNudge()}<div class="list">${list.map( (c, i) => chatRow(c, i, an)).join('') || `<p class="empty">${W.chats.length ? t('noFilter') : t('noChats')}</p>`}</div></div>`
                    }
                    if (tab === 'contacts')
                        return `${top3(t('tabContacts'), '', `<button class="gb dk" data-act="newcontact" aria-label="${t('newContact')}">${I.plus}</button>`)}<div class="sc"><div class="list">${sorted().map( (c, i) => `<button class="row${fu(i)}" data-act="contact" data-id="${c.id}">${av(c.avatar, 46)}<span class="rb"><span class="cn" style="flex:1">${esc(c.name)}</span>${I.chev}</span></button>`).join('') || `<p class="empty">${t('noContacts')}</p>`}</div></div>`;
                    if (tab === 'status') {
                        const ms = W.me.stories
                          , all = sorted()
                          , rec = all.filter(c => c.stories.length && !c.seen)
                          , seen = all.filter(c => c.stories.length && c.seen)
                          , oth = all.filter(c => !c.stories.length);
                        let k = 0;
                        const row = c => {
                            const has = c.stories.length;
                            return `<button class="row${fu(++k)}" data-act="${has ? 'viewstory' : 'stcontact'}" data-id="${c.id}">${has ? stThumb(c.id, 56, 'st' + (c.seen ? ' seen' : '')) : av(c.avatar, 56, 0, c.st ? ('st' + (c.seen ? ' seen' : '')) : '')}<span class="rb"><span class="rc"><span class="cn">${esc(c.name)}</span><span class="pv">${esc(has ? (c.stories.at(-1).time || t('justNow')) : (c.st || t('none')))}</span></span></span></button>`
                        }
                        ;
                        const grp = (lab, arr) => arr.length ? `<p class="sec">${lab}</p><div class="g stl">${arr.map(row).join('')}</div>` : '';
                        return `${top3(t('tabStatus'), '', `<button class="gb" data-act="newstory" data-k="img" aria-label="${t('addPhotoSt')}">${I.camF}</button><button class="gb" data-act="newstory" data-k="text" aria-label="${t('addTextSt')}">${I.pen}</button>`)}<div class="sc grp"><div class="g stl gtop${fu(0)}"><button class="row" data-act="mystory"><span class="mya">${ms.length ? stThumb('me', 56, 'st') : av(W.me.avatar, 56)}${ms.length ? '' : `<i class="myp">${I.plus}</i>`}</span><span class="rb"><span class="rc"><span class="cn">${t('myStatus')}</span><span class="pv">${esc(ms.length ? (ms.at(-1).time || t('justNow')) : (W.me.st || t('addStatus')))}</span></span></span></button></div>${grp(t('sRecent'), rec)}${grp(t('sViewed'), seen)}${grp(t('sOthers'), oth)}</div>`
                    }
                    if (tab === 'calls')
                        return `${top3(t('tabCalls'), '', `<button class="gb dk" data-act="newcall" aria-label="${t('newCall')}">${I.plus}</button>`)}<div class="sc"><div class="list">${W.calls.map( (k, i) => callRow(k, i, an)).join('') || `<p class="empty">${t('noCalls')}</p>`}</div></div>`;
                    return `${top3(t('tabSettings'))}<div class="sc grp">
 <div class="g gtop${fu(0)}"><button class="row" data-act="sub" data-p="account">${av(W.me.avatar, 64)}<span class="rb" style="min-height:88px"><span class="rc"><span class="big">${esc(W.me.name)}</span><span class="pv">${esc(W.me.about || t('empty'))}</span></span><span class="qr">${I.qr}</span></span></button></div>
 ${proRow()}${gdRow()}<div class="g${fu(1)}">${SR('starred', t('sStarred'), 'decor')}${SR('linked', t('sLinked'), 'decor')}</div>
 <div class="g${fu(2)}">${SR('account', t('sAccount'), 'sub', 'account')}${SR('privacy', t('sPrivacy'), 'decor')}${SR('chats', t('sChats'), 'sub', 'chatset')}${SR('notif', t('sNotif'), 'sub', 'notif')}${SR('storage', t('sStorage'), 'sub', 'data')}</div>
 <div class="g${fu(3)}">${SR('lang', t('sLang'), 'sub', 'lang', LANGN[W.lang])}${SR('help', t('sHelp'), 'decor')}${SR('invite', t('sInvite'), 'decor')}</div>
 <div class="g${fu(4)}"><a class="row" href="/" data-nav="home"><span class="rb"><span class="nm tint">${t('exit')}</span></span></a></div>
 <p class="foot">${t('foot')}</p></div>`
                }
                function autoDate() {
                    try {
                        return new Intl.DateTimeFormat(W.lang === 'en' ? 'en-GB' : 'id-ID',{
                            weekday: 'long',
                            day: 'numeric',
                            month: 'long'
                        }).format(new Date())
                    } catch (e) {
                        return ''
                    }
                }
                function autoLockTime() {
                    const d = new Date();
                    return W.lang === 'en' ? d.getHours() + ':' + pad(d.getMinutes()) : pad(d.getHours()) + '.' + pad(d.getMinutes())
                }
                const wpCss = v => v === 'img' && okImg(W.lock.wpImg) ? `url(&quot;${W.lock.wpImg}&quot;) center/cover` : (WP[v] || WP.g1);
                function subHTML(p) {
                    const nb = ttl => top3(ttl, `<button class="gb" data-act="back" aria-label="${t('back')}">${I.back}</button>`);
                    if (p === 'protopup' || p === 'probill' || p === 'pro')
                        return `${nb('')}`; // Halaman Pro, koin, dan pembayaran dihapus.
                    if (p === 'account') {
                        const me = W.me
                          , row = (v) => `<div class="g"><button class="row" data-act="profile"><span class="rb"><span class="nm${v ? '' : ' red'}" style="${v ? '' : 'opacity:.5;color:var(--sub)!important'}">${esc(v || t('empty'))}</span>${I.chev}</span></button></div>`;
                        return `${nb(t('profile'))}<div class="sc grp"><div class="prof"><label>${av(me.avatar, 124)}<input type="file" accept="image/*" hidden data-meav></label><button class="lnk" data-act="profile">${t('edit')}</button></div>
  <p class="sec">${t('fName')}</p>${row(me.name)}<p class="sec">${t('fAbout')}</p>${row(me.about)}<p class="sec">${t('fPhoneNum')}</p>${row(me.phone)}<p class="sec">${t('fMyStatus')}</p>${row(me.st)}</div>`
                    }
                    if (p === 'chatset')
                        return `${nb(t('sChats'))}<div class="sc grp"><div class="g" style="margin-top:12px">${cell(t('sFont'), 'font', (+W.prefs.fs || 16.5) + ' pt')}${cell(t('sBg'), 'bg')}${cell(t('sAppear'), 'appearance', W.theme === 'auto' ? t('auto') : W.theme === 'dark' ? t('dark') : t('light'))}${cell(t('sPrefs'), 'prefs')}</div></div>`;
                    if (p === 'font') {
                        const fs = +W.prefs.fs || 16.5;
                        return `${nb(t('sFont'))}<div class="sc grp nz"><div class="fsz ${bgCls(curBg())}" style="margin-top:12px;${bgCss(curBg()).replace(/"/g, '&quot;')}"><div class="b in first lst" style="cursor:default">${esc(t('fsDemoIn'))}<span class="sp" style="width:2.35em"></span><span class="mt">21.40</span>${TAIL}</div><div class="b out first lst" style="cursor:default;margin-top:8px">${esc(t('fsDemoOut'))}<span class="sp" style="width:3.5em"></span><span class="mt">21.41${tick('read')}</span>${TAIL}</div></div>
  <div class="g"><label class="fsl"><span style="font-size:13px">A</span><input type="range" min="13" max="23" step="0.5" value="${fs}" data-fs aria-label="${t('sFont')}"><span style="font-size:22px">A</span></label></div><p class="foot" style="margin:0" data-fsv>${fs} pt · ${t('fsHint')}</p></div>`
                    }
                    if (p === 'data') {
                        if (GCID)
                            GD.load().catch( () => {}
                            );
                        return `${nb(t('sStorage'))}<div class="sc grp">${gdBlock()}<div class="g" style="margin-top:12px"><button class="row" data-act="backup"><span class="rb"><span class="nm tint">${t('backup')}</span></span></button><label class="row" style="cursor:pointer"><span class="rb"><span class="nm tint">${t('restore')}</span></span><input type="file" accept=".json,application/json" hidden data-restore></label><button class="row" data-act="reset"><span class="rb"><span class="nm red">${t('reset')}</span></span></button></div><p class="foot" style="margin:0">${t('foot')}</p></div>`
                    }
                    if (p === 'lang')
                        return `${nb(t('sLang'))}<div class="sc grp"><div class="g" style="margin-top:12px">${['id', 'en'].map(k => `<button class="row" data-act="lang" data-v="${k}"><span class="rb"><span class="nm">${LANGN[k]}</span>${W.lang === k ? I.check : ''}</span></button>`).join('')}</div></div>`;
                    if (p === 'appearance') {
                        const a = W.theme === 'auto';
                        return `${nb(t('sAppear'))}<div class="sc grp"><div class="g" style="margin-top:12px"><label class="row"><span class="rb"><span class="nm">${t('auto')}</span><input type="checkbox" class="sw" data-auto${a ? ' checked' : ''}></span></label></div><div class="g${a ? ' dis' : ''}">${[['light', t('light')], ['dark', t('dark')]].map( ([v,l]) => `<button class="row" data-act="theme" data-v="${v}"><span class="rb"><span class="nm">${l}</span>${!a && W.theme === v ? I.check : ''}</span></button>`).join('')}</div></div>`
                    }
                    if (p === 'prefs') {
                        const sw = (k, ttl, d) => `<label class="row"><span class="rb"><span class="rc"><span class="nm">${ttl}</span>${d ? `<span class="pv wrap">${d}</span>` : ''}</span><input type="checkbox" class="sw" data-pref="${k}"${W.prefs[k] ? ' checked' : ''}></span></label>`;
                        return `${nb(t('sPrefs'))}<div class="sc grp"><p class="sec" style="margin-top:12px">${t('pMsg')}</p><div class="g">${sw('blue', t('pBlue'), t('pBlueD'))}${sw('dot', t('pDot'), t('pDotD'))}<label class="row"><span class="rb"><span class="rc"><span class="nm">${t('pClk')}</span><span class="pv wrap">${t('pClkD')}</span></span><select class="psel" data-prefsel="clk">${[['auto', t('clkAuto')], ['now', t('clkNow')], ['same', t('clkSame')]].map( ([v,l]) => `<option value="${v}"${(W.prefs.clk || 'auto') === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></span></label></div><p class="sec">${t('pPhoto')}</p><div class="g">${sw('orig', t('pOrig'), t('pOrigD'))}</div><p class="sec">${t('pView')}</p><div class="g"><label class="row"><span class="rb"><span class="rc"><span class="nm">${t('pShape')}</span><span class="pv wrap">${t('pShapeD')}</span></span><select class="psel" data-prefsel="shape">${[['round', t('shRound')], ['classic', t('shClassic')]].map( ([v,l]) => `<option value="${v}"${(W.prefs.shape || 'round') === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></span></label><label class="row"><span class="rb"><span class="rc"><span class="nm">${t('pFrame')} <i class="ptag">PRO</i></span><span class="pv wrap">${t('pFrameD')}</span></span><select class="psel" data-prefsel="frame">${[['full', t('frFull')], ['1:1', '1:1'], ['4:5', '4:5']].map( ([v,l]) => `<option value="${v}"${(W.prefs.frame || 'full') === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></span></label></div></div>`
                    }
                    if (p === 'bg') {
                        const cols = ['#FFE485', '#F698DB', '#E1EEAF', '#FFD3E4', '#92D1FF', '#FFD058', '#AFDFEE', '#FFBDB4', '#F1EBE4', '#F72967', '#46C6D7', '#BCACDD']
                          , em = bgEdit || curMode()
                          , b = (em === 'dark' ? W.bgD : W.bg) || {
                            t: 'wa'
                        }
                          , wa0 = W.prefs.bubble === 'wa' || W.prefs.bubble === 'wac'
                          , pc = em === 'dark' ? (wa0 ? '#0b0c0c' : '#000') : (wa0 ? '#f5f1eb' : '#fff')
                          , eimg = imgFor(em);
                        const bub = ['#50a768', '#dffbd6', '#5a48d5', '#e6e0fc', '#b460d6', '#edd9f4', '#d6735a', '#f9e3d9', '#398177', '#d2f0ed', '#3d66e2', '#d6e7fb', '#214a75', '#d6e2ec', '#404f3c', '#e0e7df', '#692230', '#f5cfd8', '#333333', '#dadbdc', '#428ff7', '#d6e7fc', '#333536', '#dadbdd', '#459adc', '#d6e2ed', '#966b4c', '#f0ded2', '#bda98a', '#eee9e0', '#4aa586', '#dcfbed', '#e0cc43', '#fcf8b7', '#7da244', '#e8fec3', '#d34471', '#f8dbe6', '#d62e3f', '#f5d9dc', '#d3482e', '#f9dcce', '#ddb843', '#fcf0d7'];
                        const tile = (tp, c, label, style) => `<button class="bgt${b.t === tp && (tp !== 'color' || b.c === c) ? ' on' : ''}" data-act="bg" data-t="${tp}" data-c="${c || ''}" style="${style}" aria-label="${label || c}"><i></i><i></i><span>${label}</span></button>`;
                        const wa1 = W.prefs.bubble === 'wa';
                        return `${nb(t('sBg'))}<div class="sc grp"><p class="sec" style="margin-top:12px">${t('bubbleTheme')}</p><div class="thm">${[['wa', '#d9fdd3', '#f5f1eb', t('waGreen'), t('waGreenD')], ['wac', '#dcf8c6', '#ece5dd', t('waClassic'), t('waClassicD')]].map( ([k,o,bgc,ttl,sub]) => {
                            const on = W.prefs.bubble === k;
                            return `<button class="tht${on ? ' on' : ''}" data-act="bubble" data-c="${k}"><span class="tp"><span style="background:${bgc}"><i style="background:#fff"></i><i style="background:${o}"></i></span><span style="background:#0b0c0c"><i style="background:#242626"></i><i style="background:#144d37"></i></span></span><span><b>${ttl}</b><small>${sub}</small></span>${on ? I.check : ''}</button>`
                        }
                        ).join('')}</div>
  <p class="sec">${t('custom')}</p><div class="bcl">${bub.map(c => {
                            const on = String(W.prefs.bubble).toLowerCase() === c;
                            return `<button data-act="bubble" data-c="${c}" class="${on ? 'on' : ''}" style="--c:${c}" aria-label="Bubble ${c}"${on ? ' aria-pressed="true"' : ''}>${on ? '<i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12.5l4 4 8-9"/></svg></i>' : ''}</button>`
                        }
                        ).join('')}</div>
  <p class="sec">${t('wallpaper')}</p><div class="seg"><button data-act="bgmode" data-v="light" class="${em === 'light' ? 'on' : ''}">${t('bgForLight')}</button><button data-act="bgmode" data-v="dark" class="${em === 'dark' ? 'on' : ''}">${t('bgForDark')}</button></div><p class="foot" style="margin:-6px 0 12px">${t('bgModeHint')}</p><div class="bgg${em === 'dark' ? ' dk' : ''}">${tile('wa', '', t('waDefault'), 'background-color:' + pc).replace('class="bgt', 'class="bgt ' + (em === 'dark' ? 'wpwd' : 'wpwl'))}${tile('plain', '', t('plain'), 'background:' + pc)}${tile('doodle', '', t('pattern'), `background-color:${pc};background-image:${dood(em === 'dark' ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.07)')};background-size:150px`)}${cols.map(c => tile('color', c, '', `background:${c}`)).join('')}<label class="bgt${b.t === 'img' ? ' on' : ''}" style="${okImg(eimg) ? `background:url(&quot;${eimg}&quot;) center/cover` : 'background:var(--cell)'};cursor:pointer"><i></i><i></i><span>${t('ownPhoto')}</span><input type="file" accept="image/*" hidden data-bgimg></label></div></div>`
                    }
                    if (p === 'notif') {
                        const lk = W.lock
                          , nf = W.notif
                          , sel = (k, opts, v) => `<select data-nf="${k}">${opts.map( ([a,b]) => `<option value="${esc(a)}"${String(a) === String(v) ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
                        return `${nb(t('sNotif'))}<div class="sc grp">
  <p class="sec" style="margin-top:12px">${t('nLock')}</p>
  <div class="g"><button class="row" data-act="lock"><span class="rb"><span class="nm tint">${t('nView')}</span>${I.chev}</span></button></div>
  <div class="g"><label class="fi"><span>${t('nTime')}</span><input data-lk="time" value="${esc(lk.time)}" placeholder="${esc(autoLockTime())}"></label><label class="fi"><span>${t('nDate')}</span><input data-lk="date" value="${esc(lk.date)}" placeholder="${esc(autoDate())}"></label><label class="row"><span class="rb"><span class="nm">${t('nPreview')}</span><input type="checkbox" class="sw" data-lk="preview"${lk.preview ? ' checked' : ''}></span></label></div>
  <p class="sec">${t('nWall')}</p><div class="wpg">${Object.keys(WP).map(k => `<button class="wpt${lk.wp === k ? ' on' : ''}" data-act="wp" data-v="${k}" style="background:${WP[k]}" aria-label="${k}">${esc(lk.time || autoLockTime())}</button>`).join('')}<label class="wpt${lk.wp === 'img' ? ' on' : ''}" style="background:${okImg(lk.wpImg) ? wpCss('img') : 'var(--cell)'};${okImg(lk.wpImg) ? '' : 'color:var(--tint);text-shadow:none'}">${okImg(lk.wpImg) ? esc(lk.time || autoLockTime()) : ''}<small>${t('ownPhoto')}</small><input type="file" accept="image/*" hidden data-wpimg></label></div>
  <p class="sec">${t('nList')}</p><div class="g">${lk.notifs.map(n => {
                            const c = C(n.cid);
                            return `<button class="row" data-act="lnotif" data-id="${n.id}">${av(c?.avatar, 36)}<span class="rb"><span class="rc"><span class="cn" style="font-size:16px">${esc(n.name || c?.name || 'WhatsApp')}${n.group ? ` <span style="font-weight:400;color:var(--sub)">@ ${esc(n.group)}</span>` : ''}</span><span class="pv">${esc(n.text)}</span></span>${I.chev}</span></button>`
                        }
                        ).join('')}<button class="row" data-act="lnotif"><span class="rb"><span class="nm tint">${t('nAdd')}</span></span></button></div>
  <p class="sec">${t('nBanner')}</p><div class="g">
   <label class="fi"><span>${t('nChat')}</span>${sel('chat', W.chats.map(c => [c.id, chatName(c)]), nf.chat || W.chats[0]?.id)}</label>
   <label class="fi"><span>${t('nKind')}</span>${sel('kind', [['msg', t('kMsg')], ['voice', t('kVoice')], ['video', t('kVideo')]], nf.kind || 'msg')}</label>
   <label class="fi col" data-nmsg${nf.kind && nf.kind !== 'msg' ? ' hidden' : ''}><span>${t('nMsg')}</span><textarea data-nf="text" rows="2">${esc(nf.text)}</textarea></label>
   <label class="fi"><span>${t('nDelay')}</span>${sel('delay', [[0, t('now')], [3, t('secs', 3)], [5, t('secs', 5)], [10, t('secs', 10)]], nf.delay)}</label>
   <label class="fi" data-nmsg${nf.kind && nf.kind !== 'msg' ? ' hidden' : ''}><span>${t('nHold')}</span>${sel('hold', [['0', t('hold4')], ['1', t('holdForever')]], nf.hold ? '1' : '0')}</label>
   <label class="row"><span class="rb"><span class="nm">${t('nAddChat')}</span><input type="checkbox" class="sw" data-nf="add"${nf.add ? ' checked' : ''}></span></label></div>
  <div class="g"><button class="xb b6" data-act="sendnotif">${t('nSend')}</button></div><p class="foot">${t('nSendFoot')}</p></div>`
                    }
                    return ''
                }

                /* ---------- ruang chat ---------- */
                function roomHTML(ch) {
                    const sub = ch.sub || (ch.group ? ch.group.members.map(i => C(i)?.name).filter(Boolean).concat(W.lang === 'en' ? 'You' : 'Anda').join(', ') : '');
                    return `<div class="fbx"><div class="wpb"></div><div class="msgs"><div class="ml"></div></div>
 <header class="rh"><button class="gb" data-act="back" aria-label="${t('back')}">${I.back}</button><button class="rhm" data-act="chatinfo">${av(chatAv(ch), 36, !!ch.group)}<span class="rhn"><b>${esc(chatName(ch))}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></button><span class="gp vcp"><button type="button" data-act="callmenu" aria-label="${esc(t('videoCall'))}">${I.video}<svg class="chv" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4.6l3 3 3-3"/></svg></button></span></header>
 <button class="gb dn" data-act="godown" aria-label="↓">${I.down}</button>
 <div class="ft"><span class="wmk" aria-hidden="true">my page tools au</span><div class="rpv" hidden></div><div class="bar"><div class="swr"><button class="swb gb" type="button"></button></div><button class="gb pl" data-act="attach" aria-label="+">${I.plus}</button><div class="fld"><textarea rows="1" aria-label="${t('typeMsg')}"></textarea><button class="stb" data-act="stickers" aria-label="${t('stickers')}">${I.sticker}</button></div><span class="gp wtools"><button class="cm" data-act="camera" aria-label="${t('aKamera')}">${I.cam}</button><button class="mc" data-act="mic" aria-label="mic">${I.mic}</button></span><button class="snd cir" aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.4 4.1c-.5-.9.4-1.9 1.4-1.5l16.4 8.2c.9.5.9 1.8 0 2.3L4.8 21.4c-1 .5-1.9-.6-1.4-1.5L7 13.1l7.6-1.1L7 10.9z" fill="currentColor"/></svg></button><div class="recb"><button type="button" class="recx" data-act="reccancel" aria-label="${t('delete')}">${I.trash}</button><span class="recd"></span><span class="rect">0:00</span><span class="recl">${t('recording')}</span><button type="button" class="cir recs" data-act="recsend" aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.4 4.1c-.5-.9.4-1.9 1.4-1.5l16.4 8.2c.9.5.9 1.8 0 2.3L4.8 21.4c-1 .5-1.9-.6-1.4-1.5L7 13.1l7.6-1.1L7 10.9z" fill="currentColor"/></svg></button></div></div><div class="pan" hidden></div></div></div>`
                }
                const q = s => R && R.querySelector(s);
                const isFrm = () => !!(R && R.classList.contains('frm'));
                /* posisi scroll 'paling bawah' = pesan terakhir di dasar layar. Di mode bingkai ada ruang kosong ekstra di bawah, jadi tidak pakai scrollHeight mentah */
                const endTop = ms => Math.max(0, ms.scrollHeight - ms.clientHeight - (isFrm() ? (+ms.dataset.xb || 0) : 0));
                let replyTo = null
                  , swipedAt = 0;
                const noTags = h => String(h).replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
                const whoOf = (ch, x) => x.side === 'out' ? t('you') : (ch.group ? (C(x.from)?.name || '?') : chatName(ch));
                function stQuoteHTML(q) {
                    const me = q.o === 'me'
                      , who = (me ? t('you') : (C(q.o)?.name || '~')) + ' · ' + t('stLbl')
                      , col = me ? colFor('me') : colFor(q.o);
                    const lbl = q.type === 'img' ? I.cam + esc(q.text || t('photo')) : esc(q.text || '');
                    const th = q.type === 'img' ? (okImg(q.img) ? `<img src="${q.img}" alt="">` : '') : `<i class="sqx" style="background:${esc(q.bg || STC[0])};font-family:${STF[q.font || 0].replace(/"/g, "'")}">${esc((q.text || '').slice(0, 40))}</i>`;
                    return `<div class="rq sq" data-sq="${esc(q.o)}|${esc(q.id)}" style="--rc:${col}"><span class="rqt"><b>${esc(who)}</b><span>${lbl}</span></span>${th}</div>`
                }
                function quoteHTML(ch, r) {
                    const x = r && ch.msgs.find(y => y.id === r.mid);
                    if (!x)
                        return '';
                    const me = x.side === 'out'
                      , col = me ? colFor('me') : colFor(ch.group ? x.from : ch.cid, !!ch.group);
                    const th = okImg(x.img) ? x.img : (x.kind === 'vnote' && okImg(x.vnote?.img) ? x.vnote.img : '');
                    return `<div class="rq" data-rq="${x.id}" style="--rc:${col}"><span class="rqt"><b>${esc(whoOf(ch, x))}</b><span>${msgLabel(x)}</span></span>${th ? `<img src="${th}" alt="">` : ''}</div>`
                }
                function paintReply() {
                    const box = q('.rpv');
                    if (!box)
                        return;
                    const ch = cur();
                    if (!replyTo || !ch || replyTo.chat !== ch.id || !ch.msgs.some(x => x.id === replyTo.mid)) {
                        box.hidden = true;
                        box.innerHTML = '';
                        return
                    }
                    box.hidden = false;
                    box.innerHTML = quoteHTML(ch, {
                        mid: replyTo.mid
                    }) + `<button type="button" data-act="rpx" aria-label="${t('cancel')}">${I.x}</button>`
                }
                function setReply(mid) {
                    const ch = cur();
                    if (!ch)
                        return;
                    replyTo = {
                        chat: ch.id,
                        mid
                    };
                    paintReply();
                    const tx = q('textarea');
                    if (tx)
                        tx.focus()
                }
                function jumpTo(mid) {
                    const el = R && R.querySelector(`[data-mid="${mid}"]`);
                    if (!el)
                        return;
                    el.scrollIntoView({
                        block: 'center',
                        behavior: RM() ? 'auto' : 'smooth'
                    });
                    el.classList.remove('flash');
                    void el.offsetWidth;
                    el.classList.add('flash')
                }
                function locHTML(m, ch, cls, fu, nm, meta, ml, tl, out) {
                    const l = m.loc || {}
                      , live = !!l.live;
                    const who = out ? W.me.avatar : (ch.group ? C(m.from)?.avatar : C(ch.cid)?.avatar);
                    const map = `<div class="map">${mapSVG(hash((l.name || '') + (l.addr || '') + m.id), isDark(), live ? 'none' : 'red')}${live ? `<span class="lpin${l.ended ? ' end' : ''}">${av(who, 40)}</span>` : ''}</div>`;
                    let txt = '';
                    if (live)
                        txt = `<div class="lt2"><b>${l.ended ? t('liveEnded') : t('live')}</b>${l.ended ? '' : `<small>${esc(t('liveUntil', l.until || ''))}</small>`}</div>`;
                    else if (l.name || l.addr)
                        txt = `<div class="lt2"><b>${esc(l.name)}</b>${l.addr ? `<small>${esc(l.addr)}</small>` : ''}</div>`;
                    if (!txt)
                        return `<div class="${cls} ph locb${fu} data-mid="${m.id}">${nm}${map}${meta}${tl}</div>`;
                    const btn = live && !l.ended ? `<div class="cbtn${out ? ' red' : ''}">${out ? t('stopShare') : t('viewLive')}</div>` : '';
                    return `<div class="${cls} locb${fu} data-mid="${m.id}">${nm}${map}${txt}${ml}${btn}${tl}</div>`
                }
                function bubbleHTML(m, ch, first, last, an) {
                    const out = m.side === 'out'
                      , side = out ? 'out' : 'in'
                      , fu = an ? ` fu" style="--i:${an}"` : '"';
                    const nm = first && ch.group && !out ? `<span class="snm" style="color:${colFor(m.from, true)}">${esc(C(m.from)?.name || '?')}</span>` : '';
                    const edl = m.edited && !m.del ? t('edited') : ''
                      , metaIn = `${edl ? `<em class="ed">${esc(edl)}</em>` : ''}${esc(m.time)}${out ? tick(m.st) : ''}`
                      , meta = `<span class="mt">${metaIn}</span>`
                      , sp = `<span class="sp" style="width:${(String(m.time || '').length * .4 + (out ? 1.5 : .35) + (edl ? edl.length * .36 + .3 : 0)).toFixed(2)}em"></span>`
                      , tl = last ? TAIL : '';
                    if (m.kind === 'vnote' && !m.del) {
                        const v = m.vnote || {};
                        return `<div class="vnm zb ${side}${fu} data-mid="${m.id}"><span class="vnc">${okImg(v.img) ? `<img src="${v.img}" alt="${t('videoNote')}">` : ''}<span class="vnd">${I.vmute}${esc(v.dur || '0:15')}</span></span><span class="mtp">${metaIn}</span></div>`
                    }
                    if (m.kind === 'sticker' && okImg(m.img) && !m.del)
                        return `<div class="stkm zb ${side}${fu} data-mid="${m.id}"><img src="${m.img}" alt="${t('sticker')}"><span class="mtp">${metaIn}</span></div>`;
                    const zk = !m.del && (['voice', 'loc', 'call', 'doc', 'card', 'poll'].includes(m.kind) || okImg(m.img))
                      , cls = `b ${side}${zk ? ' zb' : ''}${first ? ' first' : ''}${last ? ' lst' : ''}`
                      , ml = `<div class="mln">${metaIn}</div>`
                      , rq = (m.del || !m.fwd || m.kind === 'call' ? '' : `<div class="fwd">${m.fwd === '2' ? FWD2 : FWD1}<span>${esc(t(m.fwd === '2' ? 'fwd2' : 'fwd1'))}</span></div>`) + (m.del ? '' : m.reply ? quoteHTML(ch, m.reply) : m.sq ? stQuoteHTML(m.sq) : '');
                    if (Array.isArray(m.imgs) && m.imgs.length > 1 && !m.del) {
                        const im = m.imgs.filter(okImg).slice(0, 4)
                          , n = im.length
                          , mr = n === 4 ? Math.max(0, parseInt(m.more) || 0) : 0;
                        const bare = !m.text && !nm && !rq
                          , ti = bare && tl ? im[m.side === 'out' ? n - 1 : (n === 2 ? 0 : n === 3 ? 1 : 2)] : '';
                        return `<div class="${cls} alb${m.text ? ' cap' : ''}${bare ? ' bare' : ''}${m.dl ? ' dlm' : ''}${fu} data-mid="${m.id}"${ti ? ` style="--tlimg:url(${ti})"` : ''}>${nm}${rq}<div class="ag n${n}">${im.map( (u, i) => `<span class="at${i === 3 && mr ? ' more' : ''}"><img src="${u}" alt="${t('photo')}">${i === 3 && mr ? `<b>+${mr}</b>` : ''}</span>`).join('')}${m.dl ? dlBtn(m) : ''}</div>${m.text ? `<div class="cp"><span class="tx">${esc(m.text)}</span>${sp}</div>` : '<div class="alf"></div>'}${meta}${tl}</div>`
                    }
                    if (okImg(m.img) && !m.del) {
                        const bare = !m.text && !nm && !rq;
                        return `<div class="${cls} ph${m.text ? ' cap' : ''}${bare ? ' bare' : ''}${m.dl ? ' dlm' : ''}${m.vid ? ' vid' : ''}${fu} data-mid="${m.id}"${bare && tl ? ` style="--tlimg:url(${m.img})"` : ''}>${nm}${rq}${m.vid || m.dl ? `<span class="phw"><img src="${m.img}" alt="${t(m.vid ? 'video' : 'photo')}" class="${W.prefs.orig ? 'orig' : ''}">${m.dl ? dlBtn(m) : `<span class="vpl">${PLAYI}</span>`}${m.vid ? `<span class="vdu">${VCAMI}${esc(m.vdur || '0:15')}</span>` : ''}</span>` : `<img src="${m.img}" alt="${t('photo')}" class="${W.prefs.orig ? 'orig' : ''}">`}${m.text ? `<div class="cp"><span class="tx">${esc(m.text)}</span>${sp}</div>` : ''}${meta}${tl}</div>`
                    }
                    if (!m.del && m.kind === 'doc') {
                        const d = m.doc || {};
                        return `<div class="${cls}${fu} data-mid="${m.id}">${nm}${rq}<div class="doc">${I.doc}<span><b>${esc(d.name || 'Dokumen.pdf')}</b><small>${esc(t('pages', d.pages || '1'))} • ${esc((d.name || '').split('.').pop().toUpperCase() || 'PDF')} • ${esc(d.size || '245 KB')}</small></span></div>${m.text ? `<div class="tx" style="margin-top:6px">${esc(m.text)}</div>` : ''}${ml}${tl}</div>`
                    }
                    if (!m.del && m.kind === 'loc')
                        return locHTML(m, ch, cls, fu, nm, meta, ml, tl, out);
                    if (!m.del && m.kind === 'call') {
                        const c = m.call || {}
                          , sub = c.missed ? t('tapCallBack') : (c.dur || t('noAnswer'));
                        return `<div class="${cls} callb${fu} data-mid="${m.id}">${nm}<div class="cl"><span class="cic${c.missed ? ' miss' : ''}">${c.video ? I.sv : I.sp}</span><span class="ct"><b>${esc(callTitle(c))}</b><small>${esc(sub)}</small></span></div>${meta}${tl}</div>`
                    }
                    if (!m.del && m.kind === 'voice') {
                        const v = m.voice || {}
                          , r = rng(hash(m.id))
                          , N = 26
                          , bars = [];
                        let qt = 0;
                        for (let i = 0; i < N; i++) {
                            if (qt > 0) {
                                bars.push(0);
                                qt--;
                                continue
                            }
                            if (i > 4 && i < N - 6 && r() < .06) {
                                qt = 2 + Math.floor(r() * 3);
                                bars.push(0);
                                continue
                            }
                            bars.push(Math.round(7 + r() * 17))
                        }
                        const who = out ? W.me.avatar : (ch.group ? C(m.from)?.avatar : C(ch.cid)?.avatar)
                          , pl = VP && VP.id === m.id
                          , heard = out ? m.st === 'read' : !!v.played;
                        return `<div class="${cls} vb${fu} data-mid="${m.id}">${nm}${rq}<div class="vrow"><span class="vav">${av(who, 48)}<span class="vmic${heard ? ' pl' : ''}">${I.micF}</span></span><button type="button" class="vplay" data-vplay aria-label="play">${pl ? I.pauseS : I.playS}</button><span class="vw"><b class="vk"></b>${bars.map(h => h ? `<i style="height:${h}px"></i>` : '<i class="dt"></i>').join('')}</span></div><div class="vft"><span class="vdur">${esc(durLbl(v.dur))}</span><span class="mln">${metaIn}</span></div>${tl}</div>`
                    }
                    if (!m.del && m.kind === 'once') {
                        const o = m.once || {};
                        return `<div class="${cls}${fu} data-mid="${m.id}">${nm}${rq}<button type="button" class="once${o.opened ? ' op' : ''}" data-once>${ONCEI}<span>${esc(o.opened ? t('onceOpened') : t(o.v ? 'onceV' : 'onceP'))}</span></button>${sp}${meta}${tl}</div>`
                    }
                    if (!m.del && m.kind === 'card') {
                        const c = m.card || {};
                        return `<div class="${cls}${fu} data-mid="${m.id}">${nm}${rq}<div class="card">${av(okImg(c.av) ? c.av : null, 40)}<b>${esc(c.name || t('contact'))}</b></div>${ml}<div class="cbtn">${t('message')}</div>${tl}</div>`
                    }
                    if (!m.del && m.kind === 'poll') {
                        const p = m.poll || {
                            q: '',
                            opts: []
                        }
                          , vs = p.opts.map(o => (+o.n || 0) + (o.me ? 1 : 0))
                          , tot = Math.max(1, vs.reduce( (a, b) => a + b, 0));
                        return `<div class="${cls}${fu} data-mid="${m.id}">${nm}${rq}<div class="poll"><span class="pq">${esc(p.q)}</span><small>${p.multi === false ? t('selOne') : t('selMulti')}</small>${p.opts.map( (o, j) => `<button type="button" class="po${o.me ? ' on' : ''}" data-po="${j}"><i>${o.me ? I.pck : ''}</i><span>${esc(o.t)}</span><em>${vs[j]}</em><span class="pbar"><i style="width:${Math.round(vs[j] / tot * 100)}%"></i></span></button>`).join('')}</div>${ml}<div class="cbtn">${t('viewVotes')}</div>${tl}</div>`
                    }
                    const body = m.del ? `<span class="tx del">${I.ban}${out ? t('youDel') : t('del')}</span>` : `<span class="tx">${esc(m.text)}</span>`;
                    return `<div class="${cls}${fu} data-mid="${m.id}">${nm}${rq}${body}${sp}${meta}${tl}</div>`
                }
                const ONCEI = '<svg class="oi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 3a9 9 0 1 1-8.2 5.3"/><path d="M4.8 6.1l.01 0M6.6 4.3l.01 0M8.9 3.3l.01 0" stroke-width="2.2"/><path d="M10.4 9.3 12.6 8v8.2"/></svg>';
                const FWD1 = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.2 3.2 14 7.6l-4.8 4.4V9.4C5.6 9.4 3.4 10.6 2 13c.4-4 2.7-6.9 7.2-7.3z" fill="currentColor"/></svg>'
                  , FWD2 = '<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M7.4 3.2 12.2 7.6 7.4 12V9.4C4.6 9.4 2.9 10.4 1.6 12.4c.5-3.5 2.4-5.9 5.8-6.4z" fill="currentColor" opacity=".55"/><path d="M13.2 3.2 18 7.6l-4.8 4.4V9.4C9.6 9.4 7.4 10.6 6 13c.4-4 2.7-6.9 7.2-7.3z" fill="currentColor"/></svg>';
                function msgHTML(ch, anAll, from=0) {
                    const ms = ch.msgs
                      , n = ms.length
                      , key = m => m && !m.type && m.kind !== 'sticker' ? m.side + '|' + (m.from || '') : null;
                    return ms.slice(from).map( (m, j) => {
                        const i = j + from;
                        const an = anAll && i >= n - 14 ? (i - (n - 14) + 2) : (m.id === newId ? 1 : 0);
                        if (m.type) {
                            let tx;
                            if (m.type === 'unread')
                                tx = esc(t('unreadN', +m.n || 1));
                            else if (m.type === 'e2e')
                                tx = I.lock + esc(m.text).replace(/(Pelajari selengkapnya|Learn more)$/, '<b>$1</b>');
                            else
                                tx = esc(m.text);
                            return `<div class="chip zb ${m.type}${an ? ' fu' : ''}" style="--i:${an}" data-mid="${m.id}">${tx}</div>`
                        }
                        const k = key(m)
                          , first = k !== key(ms[i - 1]) || (m.kind === 'sticker')
                          , last = k !== key(ms[i + 1]);
                        return bubbleHTML(m, ch, first, last, an)
                    }
                    ).join('')
                }
                function renderMsgs(scroll=true, anAll=false, from=0) {
                    const ch = cur();
                    if (!ch || !R)
                        return;
                    const ms = q('.msgs')
                      , y = ms.scrollTop
                      , g = isFrm() ? Math.max(0, y - endTop(ms)) : 0;
                    q('.ml').innerHTML = msgHTML(ch, anAll, from);
                    R.dataset.mf = from;
                    paintReacts(ch);
                    newId = null;
                    if (scroll)
                        ms.scrollTop = endTop(ms) + g;
                    else
                        ms.scrollTop = y
                }
                function senders(ch) {
                    return ['out', ...(ch.group ? ch.group.members : [ch.cid])]
                }
                const ARR = d => `<svg viewBox="0 0 24 24" ${st2(1.9)}><path d="${d === 'r' ? 'M5 12h14M13 6l6 6-6 6' : 'M19 12H5M11 6l-6 6 6 6'}"/></svg>`;
                function paintSw() {
                    const ch = cur()
                      , b = q('.swb');
                    if (!ch || !b)
                        return;
                    if (!senders(ch).includes(sender))
                        sender = 'out';
                    const o = sender === 'out'
                      , nm = o ? t('me') : (C(sender)?.name || chatName(ch));
                    b.className = 'swb gb' + (o ? '' : ' in');
                    b.innerHTML = ARR(o ? 'r' : 'l');
                    b.setAttribute('aria-label', t('fSender') + ': ' + nm)
                }
                function closeSwm() {
                    const m = q('.swm');
                    if (m) {
                        m.remove();
                        return true
                    }
                    return false
                }
                function openSwm() {
                    if (closeSwm())
                        return;
                    const ch = cur()
                      , m = document.createElement('div');
                    m.className = 'swm';
                    m.setAttribute('role', 'menu');
                    m.innerHTML = `<div class="pv" style="padding:4px 10px 6px;font-size:12.5px">${t('pickSender')}</div>` + senders(ch).map(id => {
                        const me = id === 'out'
                          , c = me ? null : C(id);
                        return `<button type="button" data-sid="${id}" class="${sender === id ? 'on' : ''}">${av(me ? W.me.avatar : c?.avatar, 28)}<span>${esc(me ? t('me') : c?.name || '?')}</span><small>${me ? '→' : '←'}</small></button>`
                    }
                    ).join('');
                    q('.swr').append(m);
                    m.querySelectorAll('button').forEach(x => {
                        keepFocus(x);
                        x.addEventListener('click', () => {
                            sender = x.dataset.sid;
                            closeSwm();
                            paintSw()
                        }
                        )
                    }
                    )
                }
                function keepFocus(el) {
                    el.addEventListener('mousedown', e => e.preventDefault());
                    el.addEventListener('touchend', e => {
                        if (e.cancelable) {
                            e.preventDefault();
                            el.click()
                        }
                    }
                    )
                }
                function bindRoom(ch, an) {
                    const ms = q('.msgs')
                      , tx = q('textarea')
                      , ft = q('.ft')
                      , dn = q('.dn')
                      , rh = q('.rh')
                      , ml = q('.ml');
                    wpRules();
                    const cb0 = curBg()
                      , wpb = q('.wpb');
                    wpb.style.cssText = bgCss(cb0);
                    const bc = bgCls(cb0);
                    if (bc)
                        wpb.classList.add(bc);
                    const pads = () => {
                        if (!ml.isConnected)
                            return;
                        const cw = ml.clientWidth - 24;
                        if (cw > 0) {
                            wa.style.setProperty('--mlw', cw + 'px');
                            wa.style.setProperty('--bw', Math.round(cw * .78) + 'px')
                        }
                        const atB = Math.abs(endTop(ms) - ms.scrollTop) < 60
                          , g = isFrm() ? Math.max(0, ms.scrollTop - endTop(ms)) : 0;
                        const fr = isFrm()
                          , xb = fr ? Math.max(0, Math.round(ms.clientHeight - rh.offsetHeight - ft.offsetHeight - 56)) : 0;
                        ms.dataset.xb = xb;
                        ml.style.paddingTop = (rh.offsetHeight + 4 + xb) + 'px';
                        ml.style.paddingBottom = (ft.offsetHeight + 8 + xb) + 'px';
                        dn.style.bottom = (ft.offsetHeight + 10) + 'px';
                        if (atB || g)
                            ms.scrollTop = endTop(ms) + g
                    }
                    ;
                    R._pads = pads;
                    if (window.ResizeObserver) {
                        const ro2 = new ResizeObserver(pads);
                        ro2.observe(ms)
                    }
                    pads();
                    if (window.ResizeObserver) {
                        const ro = new ResizeObserver(pads);
                        ro.observe(rh);
                        ro.observe(ft)
                    }
                    /* chat panjang: gambar 40 pesan terakhir dulu biar layar langsung geser, sisanya menyusul setelah transisi */
                    const mf = Math.max(0, ch.msgs.length - 40);
                    renderMsgs(true, an, mf);
                    paintSw();
                    if (mf) {
                        const pg = R;
                        setTimeout( () => {
                            if (R !== pg || !pg.isConnected || cur() !== ch || +pg.dataset.mf !== mf)
                                return;
                            const fromB = ms.scrollHeight - ms.scrollTop;
                            renderMsgs(false);
                            ms.scrollTop = ms.scrollHeight - fromB
                        }
                        , 620)
                    }
                    tx.value = drafts[ch.id] || '';
                    const auto = () => {
                        const k = +getComputedStyle(wa).getPropertyValue('--fsk') || 1;
                        tx.style.height = Math.round(44 * k) + 'px';
                        tx.style.height = Math.min(tx.scrollHeight, Math.round(124 * k)) + 'px';
                        ft.classList.toggle('has', !!tx.value.trim())
                    }
                    ;
                    auto();
                    tx.addEventListener('input', () => {
                        drafts[ch.id] = tx.value;
                        auto()
                    }
                    );
                    const fix = () => {
                        if (R)
                            R.scrollTop = 0;
                        stage.scrollTop = 0;
                        wa.scrollTop = 0
                    }
                    ;
                    R.addEventListener('scroll', fix);
                    stage.addEventListener('scroll', fix);
                    tx.addEventListener('touchend', e => {
                        if (document.activeElement === tx || panel)
                            return;
                        e.preventDefault();
                        try {
                            tx.focus({
                                preventScroll: true
                            })
                        } catch (_) {
                            tx.focus()
                        }
                    }
                    , {
                        passive: false
                    });
                    tx.addEventListener('focus', () => {
                        closePanel();
                        requestAnimationFrame(fix);
                        ft.classList.add('typing');
                        setTimeout( () => {
                            if (!isFrm())
                                ms.scrollTop = endTop(ms)
                        }
                        , 300)
                    }
                    );
                    tx.addEventListener('blur', () => setTimeout( () => {
                        if (document.activeElement !== tx) {
                            ft.classList.remove('typing');
                            closeSwm()
                        }
                    }
                    , 150));
                    tx.addEventListener('keydown', e => {
                        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) {
                            e.preventDefault();
                            send()
                        }
                    }
                    );
                    const swb = q('.swb')
                      , snd = q('.snd');
                    keepFocus(swb);
                    keepFocus(snd);
                    q('.rpv').addEventListener('mousedown', e => e.preventDefault());
                    paintReply();
                    swb.addEventListener('click', () => {
                        const c = cur();
                        if (c.group) {
                            openSwm();
                            return
                        }
                        sender = sender === 'out' ? c.cid : 'out';
                        paintSw()
                    }
                    );
                    snd.addEventListener('click', send);
                    ms.addEventListener('scroll', () => dn.classList.toggle('on', endTop(ms) - ms.scrollTop > 180), {
                        passive: true
                    });
                    let sw = null;
                    ms.addEventListener('pointerdown', e => {
                        const b = e.target.closest('[data-mid]');
                        if (!b || e.target.closest('[data-po],[data-vplay],[data-rq],[data-sq]'))
                            return;
                        const m = cur()?.msgs.find(x => x.id === b.dataset.mid);
                        if (!m || m.type)
                            return;
                        sw = {
                            b,
                            x: e.clientX,
                            y: e.clientY,
                            dx: 0,
                            on: false
                        }
                    }
                    );
                    ms.addEventListener('pointermove', e => {
                        if (!sw)
                            return;
                        const dx = e.clientX - sw.x
                          , dy = e.clientY - sw.y;
                        if (!sw.on) {
                            if (Math.abs(dy) > 12) {
                                sw = null;
                                return
                            }
                            if (dx > 8 && dx > Math.abs(dy) * 1.4) {
                                sw.on = true;
                                sw.b.classList.remove('fu')
                            } else
                                return
                        }
                        sw.dx = Math.max(0, Math.min(80, dx));
                        sw.b.style.transition = 'none';
                        sw.b.style.transform = `translateX(${sw.dx}px)`
                    }
                    );
                    const swEnd = () => {
                        if (!sw)
                            return;
                        const x = sw;
                        sw = null;
                        if (!x.on)
                            return;
                        swipedAt = Date.now();
                        x.b.style.transition = 'transform .28s cubic-bezier(.2,.8,.2,1)';
                        x.b.style.transform = '';
                        if (x.dx >= 56)
                            setReply(x.b.dataset.mid)
                    }
                    ;
                    ms.addEventListener('pointerup', swEnd);
                    ms.addEventListener('pointercancel', swEnd);
                    ms.addEventListener('click', e => {
                        if (Date.now() - swipedAt < 400)
                            return;
                        if (closeSwm())
                            return;
                        if (document.activeElement === tx) {
                            tx.blur();
                            return
                        }
                        if (panel) {
                            closePanel();
                            return
                        }
                        const po = e.target.closest('[data-po]');
                        if (po) {
                            votePoll(po.closest('[data-mid]').dataset.mid, +po.dataset.po);
                            return
                        }
                        const rqe = e.target.closest('[data-rq]');
                        if (rqe) {
                            jumpTo(rqe.dataset.rq);
                            return
                        }
                        const sqe = e.target.closest('[data-sq]');
                        if (sqe) {
                            openSq(sqe.dataset.sq);
                            return
                        }
                        const oc = e.target.closest('[data-once]');
                        if (oc) {
                            const id = oc.closest('[data-mid]').dataset.mid
                              , m = cur().msgs.find(x => x.id === id);
                            if (m && m.side === 'in' && !(m.once || {}).opened) {
                                viewOnce(m);
                                return
                            }
                        }
                        const vp = e.target.closest('[data-vplay]');
                        if (vp) {
                            playVoice(vp.closest('[data-mid]').dataset.mid);
                            return
                        }
                        const db = e.target.closest('[data-dl]');
                        if (db) {
                            const id = db.closest('[data-mid]').dataset.mid
                              , m = cur().msgs.find(x => x.id === id);
                            if (m && m.dl && !db.classList.contains('ing')) {
                                db.classList.add('ing');
                                setTimeout( () => {
                                    m.dl = false;
                                    save();
                                    renderMsgs(false)
                                }
                                , RM() ? 0 : 1100)
                            }
                            return
                        }
                        const b = e.target.closest('[data-mid]');
                        if (b)
                            editMsg(b.dataset.mid)
                    }
                    )
                }
                function votePoll(id, j) {
                    const ch = cur()
                      , m = ch && ch.msgs.find(x => x.id === id);
                    if (!m || !m.poll)
                        return;
                    const o = m.poll.opts[j];
                    if (!o)
                        return;
                    const on = !o.me;
                    if (m.poll.multi === false)
                        m.poll.opts.forEach(x => x.me = false);
                    o.me = on;
                    save();
                    renderMsgs(false)
                }
                function pushMsg(extra) {
                    const ch = cur();
                    const rp = replyTo && replyTo.chat === ch.id && !extra.reply ? {
                        mid: replyTo.mid
                    } : null;
                    if (rp) {
                        replyTo = null;
                        paintReply()
                    }
                    const m = {
                        reply: rp,
                        id: uid(),
                        side: sender === 'out' ? 'out' : 'in',
                        from: sender === 'out' || !ch.group ? null : sender,
                        text: '',
                        ...( () => {
                            const nt = nextTime(ch, extra);
                            return {
                                time: nt.time,
                                ts: nt.ts
                            }
                        }
                        )(),
                        st: W.prefs.blue ? 'read' : 'recv',
                        ...extra
                    };
                    ch.msgs.push(m);
                    const i = W.chats.indexOf(ch);
                    if (i > 0) {
                        W.chats.splice(i, 1);
                        W.chats.unshift(ch)
                    }
                    newId = m.id;
                    renderMsgs();
                    save();
                    return m
                }
                function send() {
                    const tx = q('textarea');
                    if (!tx)
                        return;
                    const v = tx.value.replace(/\s+$/, '');
                    if (!v.trim())
                        return;
                    pushMsg({
                        text: v
                    });
                    tx.value = '';
                    drafts[cur().id] = '';
                    tx.dispatchEvent(new Event('input'))
                }
                function pickFile(cb, cap) {
                    document.querySelectorAll('input.wa-pick').forEach(x => x.remove());
                    const f = document.createElement('input');
                    f.type = 'file';
                    f.accept = 'image/*';
                    f.className = 'wa-pick';
                    if (cap)
                        f.capture = 'environment';
                    f.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
                    document.body.append(f);
                    f.addEventListener('change', () => {
                        const fl = f.files && f.files[0];
                        setTimeout( () => f.remove(), 500);
                        if (fl)
                            cb(fl)
                    }
                    , {
                        once: true
                    });
                    f.click()
                }
                function pickFiles(cb) {
                    document.querySelectorAll('input.wa-pick').forEach(x => x.remove());
                    const f = document.createElement('input');
                    f.type = 'file';
                    f.accept = 'image/*';
                    f.multiple = true;
                    f.className = 'wa-pick';
                    f.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
                    document.body.append(f);
                    f.addEventListener('change', () => {
                        const fl = [...(f.files || [])];
                        setTimeout( () => f.remove(), 500);
                        if (fl.length)
                            cb(fl)
                    }
                    , {
                        once: true
                    });
                    f.click()
                }
                function photoCount() {
                    const P = '';
                    actions([[t('nPhoto1'), () => pickOne(false, false)], [t('nPhotoN', 2) + P, proGate( () => pickAlbum(2))], [t('nPhotoN', 3) + P, proGate( () => pickAlbum(3))], [t('nPhotoN', 4) + P, proGate( () => pickAlbum(4))], [t('nPhoto4p') + P, proGate( () => pickAlbum(4, true))], [t('aVideo') + P, proGate( () => pickOne(true, false))], [t('aPhotoDl') + P, proGate( () => pickOne(false, true))], [t('aVideoDl') + P, proGate( () => pickOne(true, true))]], t('sendPhotos'))
                }
                function pickOne(vid, dl) {
                    pickFile(async fl => {
                        try {
                            const r = await readImg(fl, 1000)
                              , tx = q('textarea')
                              , c = tx ? tx.value.trim() : '';
                            pushMsg({
                                img: r.src,
                                iw: r.w,
                                ih: r.h,
                                text: c,
                                ...(vid ? {
                                    vid: true,
                                    vdur: '0:15'
                                } : {}),
                                ...(dl ? {
                                    dl: true
                                } : {})
                            });
                            if (tx && c) {
                                tx.value = '';
                                drafts[cur().id] = '';
                                tx.dispatchEvent(new Event('input'))
                            }
                        } catch (e) {
                            toast(t('tBadPhoto'))
                        }
                    }
                    )
                }
                function pickAlbum(n, plus, dl) {
                    pickFiles(async fls => {
                        const tx = q('textarea')
                          , c = tx ? tx.value.trim() : '';
                        let rs = [];
                        try {
                            for (const fl of fls.slice(0, n))
                                rs.push(await readImg(fl, 1000))
                        } catch (e) {
                            toast(t('tBadPhoto'));
                            return
                        }
                        if (!rs.length)
                            return;
                        const go = more => {
                            const ex = rs.length === 1 ? {
                                img: rs[0].src,
                                iw: rs[0].w,
                                ih: rs[0].h,
                                text: c
                            } : {
                                img: rs[0].src,
                                imgs: rs.map(r => r.src),
                                more: rs.length === 4 ? more : 0,
                                text: c
                            };
                            if (dl)
                                ex.dl = true;
                            pushMsg(ex);
                            if (tx && c) {
                                tx.value = '';
                                drafts[cur().id] = '';
                                tx.dispatchEvent(new Event('input'))
                            }
                        }
                        ;
                        if (plus && rs.length === 4)
                            formSheet({
                                title: t('nPhoto4p'),
                                fields: [{
                                    k: 'n',
                                    l: t('fMore'),
                                    v: Math.max(1, fls.length - 4) || 3,
                                    num: 1
                                }],
                                save: v => {
                                    closeSheet();
                                    go(Math.max(1, parseInt(v.n) || 1));
                                    return false
                                }
                            });
                        else
                            go(0)
                    }
                    )
                }
                function pickPhoto(cap) {
                    pickFile(async fl => {
                        try {
                            const r = await readImg(fl, 1000)
                              , tx = q('textarea')
                              , c = tx ? tx.value.trim() : '';
                            pushMsg({
                                img: r.src,
                                iw: r.w,
                                ih: r.h,
                                text: c
                            });
                            if (tx && c) {
                                tx.value = '';
                                drafts[cur().id] = '';
                                tx.dispatchEvent(new Event('input'))
                            }
                        } catch (e) {
                            toast(t('tBadPhoto'))
                        }
                    }
                    , cap)
                }
                function addChip(type, text, extra={}) {
                    const ch = cur()
                      , m = {
                        id: uid(),
                        type,
                        text,
                        ...extra
                    };
                    ch.msgs.push(m);
                    newId = m.id;
                    renderMsgs();
                    save();
                    if (type !== 'e2e')
                        editMsg(m.id)
                }
                function setIcons() {
                    const pl = q('.pl')
                      , sb = q('.stb');
                    if (!pl)
                        return;
                    pl.innerHTML = panel === 'att' ? I.kbd : I.plus;
                    sb.innerHTML = panel === 'stk' ? I.kbd : I.sticker
                }
                function closePanel() {
                    const p = q('.pan');
                    if (!p || p.hidden)
                        return;
                    panel = null;
                    p.hidden = true;
                    setIcons();
                    R.scrollTop = 0;
                    stage.scrollTop = 0
                }
                function openPanel(kind) {
                    settle();
                    const p = q('.pan')
                      , tx = q('textarea');
                    if (panel === kind) {
                        closePanel();
                        tx.focus();
                        return
                    }
                    panel = kind;
                    tx.blur();
                    if (kind === 'att') {
                        const items = [['foto', 'aFoto'], ['kamera', 'aKamera'], ['lokasi', 'aLokasi'], ['kontak', 'aKontak'], ['dokumen', 'aDokumen'], ['polling', 'aPolling'], ['panggilan', 'aCall'], ['voice', 'aVoice'], ['bulat', 'aVnote'], ['sekali', 'aOnce'], ['tanggal', 'aTanggal'], ['info', 'aInfo'], ['enkripsi', 'aEnkripsi'], ['dihapus', 'aDihapus'], ['unread', 'aUnread']];
                        p.innerHTML = `<div class="agrid">${items.map( ([k,l], i) => `<button data-att="${k}" class="fu" style="--i:${i}"><span>${AI[k]}</span>${t(l)}</button>`).join('')}</div>`
                    } else
                        p.innerHTML = `<div class="shd"><span>${t('stickers')}</span>${W.stickers.length ? `<button data-man>${t('manage')}</button>` : ''}</div><div class="sgrid"><label class="mk">${I.plus}${t('makeSticker')}<input type="file" accept="image/*" hidden data-newstk></label>${W.stickers.map( (s, i) => `<button data-stk="${i}" class="fu" style="--i:${i}" aria-label="${t('sticker')} ${i + 1}"><img src="${okImg(s) ? s : ''}" alt=""></button>`).join('')}</div>${W.stickers.length ? '' : `<p class="pv wrap" style="margin:12px 4px 0">${t('stickerHint')}</p>`}`;
                    if (p.hidden) {
                        p.hidden = false;
                        if (!RM())
                            p.animate([{
                                transform: 'translateY(100%)'
                            }, {
                                transform: 'none'
                            }], {
                                duration: 440,
                                easing: EASE
                            })
                    }
                    setIcons();
                    const ms = q('.msgs');
                    setTimeout( () => {
                        ms.scrollTop = endTop(ms)
                    }
                    , 60)
                }
                function attAct(k) {
                    closePanel();
                    if (k === 'foto')
                        photoCount();
                    else if (k === 'kamera')
                        pickPhoto(true);
                    else if (k === 'lokasi')
                        locSheet();
                    else if (k === 'kontak') {
                        if (!W.contacts.length) {
                            toast(t('tNoContacts'));
                            return
                        }
                        actions(sorted().map(c => [c.name, () => pushMsg({
                            kind: 'card',
                            card: {
                                name: c.name,
                                av: c.avatar
                            }
                        })]))
                    } else if (k === 'dokumen') {
                        const m = pushMsg({
                            kind: 'doc',
                            doc: {
                                name: 'Dokumen.pdf',
                                pages: '1',
                                size: '245 KB'
                            }
                        });
                        editMsg(m.id)
                    } else if (k === 'polling') {
                        const m = pushMsg({
                            kind: 'poll',
                            poll: {
                                q: W.lang === 'en' ? 'Where should we eat?' : 'Makan di mana?',
                                multi: true,
                                opts: [{
                                    t: 'Bakso',
                                    n: 2
                                }, {
                                    t: 'Mie ayam',
                                    n: 1
                                }]
                            }
                        });
                        editMsg(m.id)
                    } else if (k === 'tanggal')
                        addChip('date', t('today'));
                    else if (k === 'info')
                        addChip('info', t('infoChips')[0]);
                    else if (k === 'enkripsi')
                        addChip('e2e', t('e2e'));
                    else if (k === 'dihapus')
                        pushMsg({
                            del: true
                        });
                    else if (k === 'unread')
                        addChip('unread', '', {
                            n: 3
                        });
                    else if (k === 'panggilan')
                        actions([[t('voiceCall'), [0, 0]], [t('videoCall'), [1, 0]], [t('missedVoice'), [0, 1]], [t('missedVideo'), [1, 1]]].map( ([l,[vd,ms]]) => [l, () => pushMsg({
                            kind: 'call',
                            call: {
                                video: !!vd,
                                missed: !!ms,
                                dur: ms ? '' : t('durChips')[1]
                            }
                        })]));
                    else if (k === 'voice')
                        manualVoice();
                    else if (k === 'bulat')
                        pickVnote();
                    else if (k === 'sekali')
                        actions([[t('onceTP'), () => pickFile(async fl => {
                            try {
                                const r = await readImg(fl, 1000);
                                pushMsg({
                                    kind: 'once',
                                    once: {
                                        v: 0,
                                        img: r.src,
                                        opened: false
                                    }
                                })
                            } catch (e) {
                                toast(t('tBadPhoto'))
                            }
                        }
                        )], [t('onceTV'), () => actions([[t('onceCover'), () => pickFile(async fl => {
                            try {
                                const r = await readImg(fl, 1000);
                                pushMsg({
                                    kind: 'once',
                                    once: {
                                        v: 1,
                                        img: r.src,
                                        opened: false
                                    }
                                })
                            } catch (e) {
                                toast(t('tBadPhoto'))
                            }
                        }
                        )], [t('onceNoCover'), () => pushMsg({
                            kind: 'once',
                            once: {
                                v: 1,
                                img: '',
                                opened: false
                            }
                        })]], t('onceTV'))]], t('aOnce'))
                }
                function locSheet() {
                    const ch = cur();
                    const lic = (bg, svg) => `<span class="lic" style="background:${bg}">${svg}</span>`;
                    const liveI = lic('#34c759', '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="2.6" fill="#fff" stroke="none"/><path d="M8.2 8.2a5.4 5.4 0 0 0 0 7.6M15.8 8.2a5.4 5.4 0 0 1 0 7.6M5.4 5.4a9.3 9.3 0 0 0 0 13.2M18.6 5.4a9.3 9.3 0 0 1 0 13.2"/></svg>');
                    const curI = lic('#0a84ff', '<svg viewBox="0 0 24 24" fill="#fff"><path d="M19.6 4.4 4.6 10.6c-.6.3-.6 1.2.1 1.4l5.6 1.7 1.7 5.6c.2.7 1.1.7 1.4.1z"/></svg>');
                    const pinI = lic('#ff3b30', '<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2.5a7 7 0 0 0-7 7c0 5 7 12 7 12s7-7 7-12a7 7 0 0 0-7-7zm0 4.4a2.6 2.6 0 1 1 0 5.2 2.6 2.6 0 0 1 0-5.2z" fill-rule="evenodd"/></svg>');
                    sheet(`<div class="shh"><button data-x>${t('cancel')}</button><b>${t('sendLoc')}</b><span></span></div><div class="shb"><div class="lmap">${mapSVG(hash(ch.id + 'here'), isDark(), 'blue')}</div>
 <div class="g"><button class="row" data-live>${liveI}<span class="rb"><span class="nm" style="color:#1daa61;font-weight:500">${t('shareLive')}</span></span></button><button class="row" data-curr>${curI}<span class="rb"><span class="rc"><span class="nm" style="color:var(--tint);font-weight:500">${t('sendCurrent')}</span><span class="pv">${t('accurate')}</span></span></span></button></div>
 <p class="sec">${t('nearby')}</p><div class="g">${PLACES.map( (p, i) => `<button class="row" data-pl="${i}">${pinI}<span class="rb"><span class="rc"><span class="nm">${esc(p[0])}</span><span class="pv">${esc(p[1])}</span></span></span></button>`).join('')}</div>
 <p class="sec">${t('orType')}</p><div class="g"><label class="fi"><span>${t('fPlace')}</span><input name="ln" placeholder="Kos Melati"></label><label class="fi"><span>${t('fAddr')}</span><input name="la" placeholder="Jl. …"></label><button type="button" class="xb b6" data-own>${t('sendPlace')}</button></div></div>`, sh => {
                        sh.addEventListener('click', e => {
                            const x = e.target;
                            if (x.closest('[data-x]'))
                                return closeSheet();
                            if (x.closest('[data-live]')) {
                                const base = lastTime(cur()) || nowStr();
                                actions([[t('d15'), 15], [t('d60'), 60], [t('d480'), 480]].map( ([l,mn]) => [l, () => pushMsg({
                                    kind: 'loc',
                                    loc: {
                                        live: true,
                                        until: addMin(base, mn),
                                        ended: false
                                    }
                                })]), t('durTitle'));
                                return
                            }
                            if (x.closest('[data-curr]')) {
                                closeSheet();
                                pushMsg({
                                    kind: 'loc',
                                    loc: {
                                        name: '',
                                        addr: ''
                                    }
                                });
                                return
                            }
                            const pl = x.closest('[data-pl]');
                            if (pl) {
                                closeSheet();
                                const p = PLACES[+pl.dataset.pl];
                                pushMsg({
                                    kind: 'loc',
                                    loc: {
                                        name: p[0],
                                        addr: p[1]
                                    }
                                });
                                return
                            }
                            if (x.closest('[data-own]')) {
                                const n = sh.querySelector('[name=ln]').value.trim()
                                  , a = sh.querySelector('[name=la]').value.trim();
                                closeSheet();
                                pushMsg({
                                    kind: 'loc',
                                    loc: {
                                        name: n,
                                        addr: a
                                    }
                                })
                            }
                        }
                        )
                    }
                    )
                }

                /* ---------- sheet ---------- */
                /* sheet bisa ditarik ke bawah untuk ditutup, kayak iOS */
                ( () => {
                    let d = null;
                    document.addEventListener('touchstart', e => {
                        d = null;
                        const sh = e.target.closest && e.target.closest('#wa .sh');
                        if (!sh || e.touches.length > 1 || sh.closest('.shw.out'))
                            return;
                        if (e.target.closest('input,textarea,select,[contenteditable],[data-nodrag]'))
                            return;
                        const ae = document.activeElement;
                        if (ae && sh.contains(ae) && ae.matches('input,textarea,[contenteditable]'))
                            return;
                        let sc = null;
                        for (let el = e.target; el && el !== sh; el = el.parentElement) {
                            const oy = getComputedStyle(el).overflowY;
                            if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) {
                                sc = el;
                                break
                            }
                        }
                        const p = e.touches[0];
                        d = {
                            sh,
                            sc,
                            x: p.clientX,
                            y: p.clientY,
                            y0: 0,
                            dy: 0,
                            on: false,
                            ly: p.clientY,
                            lt: performance.now(),
                            v: 0
                        }
                    }
                    , {
                        passive: true
                    });
                    document.addEventListener('touchmove', e => {
                        if (!d)
                            return;
                        const p = e.touches[0]
                          , dy = p.clientY - d.y
                          , dx = p.clientX - d.x;
                        if (!d.on) {
                            if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
                                d = null;
                                return
                            }
                            if (dy < 6)
                                return;
                            if (d.sc && d.sc.scrollTop > 0) {
                                d = null;
                                return
                            }
                            d.on = true;
                            d.y0 = p.clientY;
                            d.sh.style.animation = 'none'
                        }
                        if (e.cancelable)
                            e.preventDefault();
                        const now = performance.now();
                        d.v = (p.clientY - d.ly) / Math.max(1, now - d.lt);
                        d.ly = p.clientY;
                        d.lt = now;
                        d.dy = Math.max(0, p.clientY - d.y0);
                        d.sh.style.transform = `translate3d(0,${d.dy}px,0)`;
                        const w = d.sh.parentElement;
                        if (w)
                            w.style.background = `rgba(0,0,0,${(.3 * (1 - Math.min(1, d.dy / (d.sh.offsetHeight || 1)))).toFixed(3)})`
                    }
                    , {
                        passive: false
                    });
                    const end = () => {
                        if (!d)
                            return;
                        const x = d;
                        d = null;
                        if (!x.on)
                            return;
                        const h = x.sh.offsetHeight || 1
                          , w = x.sh.parentElement;
                        if (x.dy > Math.min(140, h * .3) || x.v > .5) {
                            if (w)
                                w.style.pointerEvents = 'none';
                            const dur = Math.round(Math.max(140, Math.min(280, (h - x.dy) / Math.max(x.v, 1.2))));
                            x.sh.animate([{
                                transform: `translate3d(0,${x.dy}px,0)`
                            }, {
                                transform: 'translate3d(0,100%,0)'
                            }], {
                                duration: dur,
                                easing: 'cubic-bezier(.25,.8,.4,1)',
                                fill: 'forwards'
                            });
                            if (w)
                                w.animate([{
                                    background: w.style.background
                                }, {
                                    background: 'rgba(0,0,0,0)'
                                }], {
                                    duration: dur,
                                    fill: 'forwards'
                                }).onfinish = () => w.remove();
                            else
                                setTimeout( () => x.sh.remove(), dur)
                        } else {
                            x.sh.animate([{
                                transform: `translate3d(0,${x.dy}px,0)`
                            }, {
                                transform: 'translate3d(0,0,0)'
                            }], {
                                duration: 320,
                                easing: EASE
                            });
                            x.sh.style.transform = '';
                            if (w)
                                w.style.background = ''
                        }
                    }
                    ;
                    document.addEventListener('touchend', end);
                    document.addEventListener('touchcancel', end)
                }
                )();
                function closeSheet() {
                    const w = wa.querySelector('.shw');
                    if (!w)
                        return;
                    if (RM()) {
                        w.remove();
                        return
                    }
                    w.classList.add('out');
                    w.style.pointerEvents = 'none';
                    setTimeout( () => w.remove(), 220)
                }
                function sheet(html, bind, cls='') {
                    wa.querySelectorAll('.shw').forEach(x => x.remove());
                    const d = document.createElement('div');
                    d.className = 'shw';
                    d.innerHTML = `<div class="sh ${cls}" role="dialog" aria-modal="true">${html}</div>`;
                    wa.append(d);
                    d.addEventListener('click', e => {
                        if (e.target === d)
                            closeSheet()
                    }
                    );
                    bind && bind(d.firstElementChild)
                }
                function actions(items, head, onCancel) {
                    sheet(`<div class="asg">${head ? `<div class="ash">${esc(head)}</div>` : ''}${items.map( (x, i) => `<button data-i="${i}">${esc(x[0])}</button>`).join('')}</div><div class="asg"><button class="asc" data-i="-1">${t('cancel')}</button></div>`, sh => {
                        sh.onclick = e => {
                            const b = e.target.closest('[data-i]');
                            if (!b)
                                return;
                            closeSheet();
                            const i = +b.dataset.i;
                            if (i >= 0)
                                items[i][1]();
                            else
                                onCancel && onCancel()
                        }
                    }
                    , 'acts')
                }
                function formSheet(o) {
                    let ph = o.photo ? o.photo.src : null;
                    const fh = f => {
                        const v = esc(f.v ?? '');
                        if (f.t === 'area')
                            return `<label class="fi col"><span>${f.l}</span><textarea name="${f.k}" rows="3">${v}</textarea>${f.chips ? `<span class="chips">${f.chips.map(c => `<button type="button" data-chip="${esc(c)}" data-for="${f.k}">${esc(c)}</button>`).join('')}</span>` : ''}</label>`;
                        if (f.t === 'sel')
                            return `<label class="fi"><span>${f.l}</span><select name="${f.k}">${f.o.map( ([a,b]) => `<option value="${esc(a)}"${a === f.v ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select></label>`;
                        if (f.t === 'col') {
                            const cur = okCol(f.v) ? f.v : ''
                              , pal = [...new Set(['#7f66ff', ...NC])];
                            return `<div class="fi col"><span>${f.l}</span><div class="cols" data-cols="${f.k}"><button type="button" class="cauto${cur ? '' : ' on'}" data-c="">${esc(t('colAuto'))}</button>${pal.map(c => `<button type="button" class="sw1${cur === c ? ' on' : ''}" data-c="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}<label class="sw1 cpk${cur && !pal.includes(cur) ? ' on' : ''}" style="--c:${cur && !pal.includes(cur) ? cur : '#888'}" aria-label="${esc(t('colPick'))}"><input type="color" value="${cur || '#7f66ff'}"></label></div><input type="hidden" name="${f.k}" value="${cur}"></div>`
                        }
                        if (f.t === 'chk')
                            return `<label class="fi"><span style="flex:1;width:auto">${f.l}</span><input type="checkbox" class="sw" name="${f.k}"${f.v ? ' checked' : ''}></label>`;
                        if (f.t === 'multi')
                            return `<div class="fi col"><span>${f.l}</span><div class="mul">${f.o.map( ([a,b]) => `<label><input type="checkbox" name="${f.k}" value="${esc(a)}"${f.v.includes(a) ? ' checked' : ''}>${esc(b)}</label>`).join('') || `<span class="pv">${t('noContactsShort')}</span>`}</div></div>`;
                        return `<label class="fi${f.chips ? ' col' : ''}"><span>${f.l}</span><input name="${f.k}" value="${v}"${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}${f.num ? ' inputmode="numeric"' : ''}>${f.chips ? `<span class="chips">${f.chips.map(c => `<button type="button" data-chip="${esc(c)}" data-for="${f.k}">${esc(c)}</button>`).join('')}</span>` : ''}</label>`
                    }
                    ;
                    sheet(`<div class="shh"><button data-x>${t('cancel')}</button><b>${esc(o.title)}</b><button class="ok" data-ok>${t('save')}</button></div><div class="shb">${o.top || ''}${o.photo ? `<div class="php"><span id="phv">${av(ph, 90, o.photo.group)}</span><div><label class="lnk">${t('aFoto')}<input type="file" accept="image/*" hidden id="phi"></label><button type="button" class="lnk red" id="phr">${t('delete')}</button></div></div>` : ''}<div class="g">${o.fields.map(fh).join('')}</div>${o.extra ? `<div class="g">${o.extra.map( (x, i) => `<button type="button" class="xb ${x.cls || ''}" data-ex="${i}">${esc(x.label)}</button>`).join('')}</div>` : ''}</div>`, sh => {
                        o.bind && o.bind(sh);
                        sh.querySelectorAll('[data-cols] input[type=color]').forEach(inp => inp.addEventListener('input', () => {
                            const w = inp.closest('[data-cols]')
                              , l = inp.closest('label');
                            w.querySelectorAll('.on').forEach(x => x.classList.remove('on'));
                            l.classList.add('on');
                            l.style.setProperty('--c', inp.value);
                            sh.querySelector(`[name="${w.dataset.cols}"]`).value = inp.value
                        }
                        ));
                        sh.addEventListener('click', e => {
                            if (e.target.closest('[data-x]'))
                                return closeSheet();
                            const cb = e.target.closest('[data-cols] [data-c]');
                            if (cb) {
                                const w = cb.closest('[data-cols]');
                                w.querySelectorAll('.on').forEach(x => x.classList.remove('on'));
                                cb.classList.add('on');
                                sh.querySelector(`[name="${w.dataset.cols}"]`).value = cb.dataset.c;
                                return
                            }
                            const c = e.target.closest('[data-chip]');
                            if (c) {
                                sh.querySelector(`[name="${c.dataset.for}"]`).value = c.dataset.chip;
                                return
                            }
                            const x = e.target.closest('[data-ex]');
                            if (x) {
                                const it = o.extra[+x.dataset.ex];
                                if (it.confirm && !x.dataset.arm) {
                                    x.dataset.arm = 1;
                                    x.textContent = t('confirm');
                                    return
                                }
                                it.fn();
                                return
                            }
                            if (e.target.closest('[data-ok]')) {
                                const v = {};
                                for (const f of o.fields) {
                                    if (f.t === 'multi')
                                        v[f.k] = [...sh.querySelectorAll(`[name="${f.k}"]:checked`)].map(i => i.value);
                                    else {
                                        const el = sh.querySelector(`[name="${f.k}"]`);
                                        v[f.k] = f.t === 'chk' ? el.checked : el.value
                                    }
                                }
                                const after = o.save(v, ph);
                                closeSheet();
                                save();
                                if (after !== false)
                                    render()
                            }
                        }
                        );
                        if (o.photo) {
                            sh.querySelector('#phi').onchange = async e => {
                                const fl = e.target.files[0];
                                if (!fl)
                                    return;
                                e.target.value = '';
                                const c = await cropPhoto(fl);
                                if (!c)
                                    return;
                                ph = c;
                                sh.querySelector('#phv').innerHTML = av(ph, 90)
                            }
                            ;
                            sh.querySelector('#phr').onclick = () => {
                                ph = null;
                                sh.querySelector('#phv').innerHTML = av(null, 90, o.photo.group)
                            }
                        }
                    }
                    )
                }
                function editMsg(id) {
                    const ch = cur()
                      , m = ch && ch.msgs.find(x => x.id === id);
                    if (!m)
                        return;
                    const move = d => {
                        const i = ch.msgs.indexOf(m)
                          , j = i + d;
                        if (j < 0 || j >= ch.msgs.length)
                            return;
                        [ch.msgs[i],ch.msgs[j]] = [ch.msgs[j], ch.msgs[i]];
                        closeSheet();
                        save();
                        renderMsgs(false)
                    }
                    ;
                    const kill = {
                        label: t('delete'),
                        cls: 'red',
                        fn: () => {
                            ch.msgs = ch.msgs.filter(x => x !== m);
                            closeSheet();
                            save();
                            renderMsgs(false)
                        }
                    };
                    const mv = [{
                        label: t('moveUp'),
                        fn: () => move(-1)
                    }, {
                        label: t('moveDown'),
                        fn: () => move(1)
                    }];
                    if (m.type === 'unread') {
                        formSheet({
                            title: t('tUnread'),
                            fields: [{
                                k: 'n',
                                l: t('fCount'),
                                v: m.n || 1,
                                num: 1
                            }],
                            extra: [...mv, kill],
                            save: v => {
                                m.n = Math.max(1, parseInt(v.n) || 1);
                                renderMsgs(false);
                                return false
                            }
                        });
                        return
                    }
                    if (m.type) {
                        formSheet({
                            title: {
                                date: t('tDate'),
                                info: t('tInfo'),
                                e2e: t('tE2e')
                            }[m.type],
                            fields: [{
                                k: 'text',
                                l: t('fText'),
                                v: m.text,
                                t: m.type === 'e2e' ? 'area' : '',
                                chips: m.type === 'date' ? t('dateChips') : m.type === 'info' ? t('infoChips') : null
                            }],
                            extra: [...mv, kill],
                            save: v => {
                                m.text = v.text;
                                renderMsgs(false);
                                return false
                            }
                        });
                        return
                    }
                    const opts = [['out', t('meSide')], ...(ch.group ? ch.group.members.map(i => [i, (C(i)?.name || '?') + t('left')]) : [['in', chatName(ch) + t('left')]])];
                    const f = [];
                    const l = m.loc || {};
                    if (m.kind === 'doc')
                        f.push({
                            k: 'dname',
                            l: t('fFile'),
                            v: m.doc?.name
                        }, {
                            k: 'dpages',
                            l: t('fPages'),
                            v: m.doc?.pages,
                            num: 1
                        }, {
                            k: 'dsize',
                            l: t('fSize'),
                            v: m.doc?.size
                        }, {
                            k: 'text',
                            l: t('fNote'),
                            v: m.text,
                            t: 'area'
                        });
                    else if (m.kind === 'loc' && l.live)
                        f.push({
                            k: 'luntil',
                            l: t('fUntil'),
                            v: l.until
                        }, {
                            k: 'lended',
                            l: t('fEnded'),
                            t: 'chk',
                            v: !!l.ended
                        });
                    else if (m.kind === 'loc')
                        f.push({
                            k: 'lname',
                            l: t('fPlace'),
                            v: l.name
                        }, {
                            k: 'laddr',
                            l: t('fAddr'),
                            v: l.addr
                        });
                    else if (m.kind === 'card')
                        f.push({
                            k: 'cname',
                            l: t('fCard'),
                            v: m.card?.name
                        });
                    else if (m.kind === 'once')
                        f.push({
                            k: 'otype',
                            l: t('fOnceType'),
                            t: 'sel',
                            o: [['0', t('onceP')], ['1', t('onceV')]],
                            v: m.once?.v ? '1' : '0'
                        }, {
                            k: 'oopen',
                            l: t('fOpened'),
                            t: 'chk',
                            v: !!m.once?.opened
                        });
                    else if (m.kind === 'call')
                        f.push({
                            k: 'cvid',
                            l: t('fCallType'),
                            t: 'sel',
                            o: [['0', t('voiceCall')], ['1', t('videoCall')]],
                            v: m.call?.video ? '1' : '0'
                        }, {
                            k: 'cmiss',
                            l: t('fMissed'),
                            t: 'chk',
                            v: !!m.call?.missed
                        }, {
                            k: 'cdur',
                            l: t('fDur'),
                            v: m.call?.dur,
                            ph: t('durChips')[1],
                            chips: t('durChips')
                        });
                    else if (m.kind === 'voice')
                        f.push({
                            k: 'vdur',
                            l: t('fDur'),
                            v: m.voice?.dur,
                            ph: '0:12'
                        });
                    else if (m.kind === 'vnote')
                        f.push({
                            k: 'ndur',
                            l: t('fDur'),
                            v: m.vnote?.dur,
                            ph: '0:15'
                        });
                    else if (m.kind === 'poll')
                        f.push({
                            k: 'pq',
                            l: t('fQ'),
                            v: m.poll?.q
                        }, {
                            k: 'pmulti',
                            l: t('fMulti'),
                            t: 'chk',
                            v: m.poll?.multi !== false
                        }, {
                            k: 'popts',
                            l: t('fOpts'),
                            t: 'area',
                            v: (m.poll?.opts || []).map(o => o.t + ' | ' + (o.n || 0)).join('\n')
                        });
                    else if (m.kind !== 'sticker')
                        f.push({
                            k: 'text',
                            l: okImg(m.img) ? t('fCaption') : t('fBody'),
                            v: m.text,
                            t: 'area'
                        });
                    if (Array.isArray(m.imgs) && m.imgs.length === 4)
                        f.push({
                            k: 'amore',
                            l: t('fMore'),
                            v: m.more || 0,
                            num: 1
                        });
                    const isPh = okImg(m.img) && !m.kind
                      , isAlb = Array.isArray(m.imgs) && m.imgs.length > 1;
                    if (isPh && !isAlb)
                        f.push({
                            k: 'pvid',
                            l: t('fPhType'),
                            t: 'sel',
                            o: [['0', t('photo')], ['1', t('video')]],
                            v: m.vid ? '1' : '0'
                        });
                    if (isPh && !isAlb && m.vid)
                        f.push({
                            k: 'pvdur',
                            l: t('fDur'),
                            v: m.vdur || '0:15',
                            ph: '0:15'
                        });
                    if (isPh)
                        f.push({
                            k: 'pdl',
                            l: t('mTitle'),
                            t: 'sel',
                            o: [['0', t('mNormal')], ['1', t('mDownload')]],
                            v: m.dl ? '1' : '0'
                        }, {
                            k: 'pfsz',
                            l: t('fSize'),
                            v: fszOf(m),
                            ph: '1,2 MB'
                        });
                    const prev = ch.msgs.slice(0, ch.msgs.indexOf(m)).filter(x => !x.type).slice(-40).reverse();
                    f.push({
                        k: 'reply',
                        l: t('fReplyTo'),
                        t: 'sel',
                        o: [['', t('none')], ...prev.map(x => [x.id, whoOf(ch, x) + ': ' + noTags(msgLabel(x)).slice(0, 34)])],
                        v: m.reply?.mid || ''
                    });
                    if (m.kind !== 'call')
                        f.push({
                            k: 'fwd',
                            l: t('fFwd'),
                            t: 'sel',
                            o: [['', t('none')], ['1', t('fwd1')], ['2', t('fwd2')]],
                            v: m.fwd || ''
                        });
                    if (!m.kind || m.kind === 'img' || okImg(m.img))
                        f.push({
                            k: 'edited',
                            l: t('fEdited'),
                            t: 'chk',
                            v: !!m.edited
                        });
                    f.push({
                        k: 'time',
                        l: t('fTime'),
                        v: m.time,
                        ph: '23.41'
                    }, {
                        k: 'side',
                        l: t('fSender'),
                        t: 'sel',
                        o: opts,
                        v: m.side === 'out' ? 'out' : (ch.group ? m.from : 'in')
                    }, {
                        k: 'st',
                        l: t('fTicks'),
                        t: 'sel',
                        o: [['sent', t('tSent')], ['recv', t('tRecv')], ['read', t('tRead')]],
                        v: m.st || 'read'
                    }, {
                        k: 'del',
                        l: t('fDel'),
                        t: 'chk',
                        v: !!m.del
                    });
                    if (!m.del && m.react && m.react.e && m.react.e.length)
                        f.push({
                            k: 'rn',
                            l: t('rxCount'),
                            v: Math.max(m.react.n || 0, m.react.e.length),
                            num: 1
                        });
                    formSheet({
                        title: t('editMsg'),
                        top: m.del ? '' : rxTray(m),
                        bind: sh => rxBind(sh, m),
                        fields: f,
                        extra: [{
                            label: t('reply'),
                            fn: () => {
                                closeSheet();
                                setTimeout( () => setReply(m.id), 60)
                            }
                        }, ...mv, {
                            ...kill,
                            label: t('delMsg')
                        }],
                        save: v => {
                            if ('amore' in v)
                                m.more = Math.max(0, parseInt(v.amore) || 0);
                            if (!isPro()) {
                                let blk = false;
                                if (v.pvid === '1' && !m.vid) {
                                    v.pvid = '0';
                                    blk = true
                                }
                                if (v.pdl === '1' && !m.dl) {
                                    v.pdl = '0';
                                    blk = true
                                }
                                if (blk)
                                    setTimeout(proAsk, 350)
                            }
                            if ('pvid' in v) {
                                m.vid = v.pvid === '1';
                                if (m.vid && !m.vdur)
                                    m.vdur = '0:15'
                            }
                            if ('pvdur' in v)
                                m.vdur = v.pvdur || '0:15';
                            if ('pdl' in v)
                                m.dl = v.pdl === '1';
                            if ('pfsz' in v)
                                m.fsz = (v.pfsz || '').trim() && v.pfsz.trim() !== fszOf({
                                    ...m,
                                    fsz: ''
                                }) ? v.pfsz.trim() : '';
                            if ('rn' in v && m.react && m.react.e)
                                m.react.n = Math.max(m.react.e.length, parseInt(v.rn) || 0);
                            m.reply = v.reply ? {
                                mid: v.reply
                            } : null;
                            if ('fwd' in v)
                                m.fwd = v.fwd || '';
                            if ('edited' in v)
                                m.edited = !!v.edited;
                            if (m.kind === 'doc')
                                m.doc = {
                                    name: v.dname || 'Dokumen.pdf',
                                    pages: v.dpages || '1',
                                    size: v.dsize || ''
                                };
                            if (m.kind === 'loc')
                                m.loc = l.live ? {
                                    ...l,
                                    until: v.luntil,
                                    ended: v.lended
                                } : {
                                    ...l,
                                    name: v.lname,
                                    addr: v.laddr
                                };
                            if (m.kind === 'card')
                                m.card = {
                                    ...(m.card || {}),
                                    name: v.cname
                                };
                            if (m.kind === 'once')
                                m.once = {
                                    ...(m.once || {}),
                                    v: v.otype === '1' ? 1 : 0,
                                    opened: !!v.oopen
                                };
                            if (m.kind === 'call')
                                m.call = {
                                    video: v.cvid === '1',
                                    missed: v.cmiss,
                                    dur: v.cdur
                                };
                            if (m.kind === 'voice')
                                m.voice = {
                                    ...(m.voice || {}),
                                    dur: v.vdur || '0:00'
                                };
                            if (m.kind === 'vnote')
                                m.vnote = {
                                    ...(m.vnote || {}),
                                    dur: v.ndur || '0:00'
                                };
                            if (m.kind === 'poll') {
                                const old = m.poll?.opts || [];
                                m.poll = {
                                    q: v.pq,
                                    multi: v.pmulti,
                                    opts: v.popts.split('\n').map(x => x.trim()).filter(Boolean).map( (x, i) => {
                                        const [tt2,n] = x.split('|');
                                        const nm = tt2.trim();
                                        const prev = old.find(o => o.t === nm) || old[i];
                                        return {
                                            t: nm,
                                            n: parseInt(n) || 0,
                                            me: !!(prev && prev.t === nm && prev.me)
                                        }
                                    }
                                    )
                                };
                                if (!v.pmulti) {
                                    let seen = false;
                                    m.poll.opts.forEach(o => {
                                        if (o.me) {
                                            if (seen)
                                                o.me = false;
                                            seen = true
                                        }
                                    }
                                    )
                                }
                            }
                            if ('text' in v)
                                m.text = v.text;
                            Object.assign(m, {
                                time: v.time,
                                st: v.st,
                                del: v.del
                            });
                            if (v.side === 'out') {
                                m.side = 'out';
                                m.from = null
                            } else {
                                m.side = 'in';
                                m.from = ch.group ? v.side : null
                            }
                            renderMsgs(false);
                            return false
                        }
                    })
                }
                function chatInfo() {
                    const ch = cur()
                      , g = ch.group
                      , c = g ? null : C(ch.cid);
                    const f = [{
                        k: 'name',
                        l: g ? t('fGroupName') : t('fName'),
                        v: g ? g.name : c?.name
                    }];
                    if (c)
                        f.push({
                            k: 'phone',
                            l: t('fPhone'),
                            v: c.phone,
                            ph: '+62 …'
                        });
                    f.push({
                        k: 'sub',
                        l: t('fSub'),
                        v: ch.sub,
                        ph: g ? t('phSubG') : t('phSub'),
                        chips: g ? t('subChipsG') : t('subChips')
                    }, {
                        k: 'when',
                        l: t('fWhen'),
                        v: ch.when,
                        ph: t('phWhen'),
                        chips: t('whenChips')
                    }, {
                        k: 'unread',
                        l: t('fUnread'),
                        v: ch.unread || '',
                        num: 1,
                        ph: '0'
                    }, {
                        k: 'pin',
                        l: t('fPin'),
                        t: 'chk',
                        v: !!ch.pin
                    }, {
                        k: 'mute',
                        l: t('fMute'),
                        t: 'chk',
                        v: !!ch.mute
                    }, {
                        k: 'fav',
                        l: t('fFav'),
                        t: 'chk',
                        v: !!ch.fav
                    });
                    if (g)
                        f.push({
                            k: 'mem',
                            l: t('fMembers'),
                            t: 'multi',
                            o: sorted().map(x => [x.id, x.name]),
                            v: g.members
                        });
                    formSheet({
                        title: g ? t('groupInfo') : t('contactInfo'),
                        photo: {
                            src: g ? g.avatar : c?.avatar,
                            group: !!g
                        },
                        fields: f,
                        extra: [{
                            label: t('clearChat'),
                            cls: 'red',
                            confirm: 1,
                            fn: () => {
                                ch.msgs = [];
                                closeSheet();
                                save();
                                renderMsgs()
                            }
                        }, {
                            label: t('delChat'),
                            cls: 'red',
                            confirm: 1,
                            fn: () => {
                                W.chats = W.chats.filter(x => x !== ch);
                                closeSheet();
                                save();
                                nav.stack.pop();
                                render('pop')
                            }
                        }],
                        save: (v, ph) => {
                            if (g) {
                                g.name = v.name.trim() || 'Grup';
                                g.avatar = ph;
                                g.members = v.mem
                            } else if (c) {
                                c.name = v.name.trim() || t('noName');
                                c.phone = v.phone;
                                c.avatar = ph
                            }
                            Object.assign(ch, {
                                sub: v.sub,
                                when: v.when,
                                unread: Math.max(0, parseInt(v.unread) || 0),
                                pin: v.pin,
                                mute: v.mute,
                                fav: v.fav
                            })
                        }
                    })
                }
                function contactSheet(c) {
                    const isNew = !c;
                    c = c || {
                        id: uid(),
                        name: '',
                        phone: '',
                        about: '',
                        avatar: null,
                        st: '',
                        seen: false,
                        stories: []
                    };
                    formSheet({
                        title: isNew ? t('newContact') : t('editContact'),
                        photo: {
                            src: c.avatar
                        },
                        fields: [{
                            k: 'name',
                            l: t('fName'),
                            v: c.name,
                            ph: t('phName')
                        }, {
                            k: 'phone',
                            l: t('fPhone'),
                            v: c.phone,
                            ph: '+62 …'
                        }, {
                            k: 'about',
                            l: t('fAbout'),
                            v: c.about,
                            ph: 'Available'
                        }, {
                            k: 'st',
                            l: t('fStory'),
                            v: c.st,
                            ph: t('phStory'),
                            chips: t('storyChips')
                        }, {
                            k: 'seen',
                            l: t('fSeen'),
                            t: 'chk',
                            v: c.seen
                        }, {
                            k: 'col',
                            l: t('fCol'),
                            t: 'col',
                            v: c.col
                        }],
                        extra: isNew ? null : [{
                            label: t('message'),
                            fn: () => {
                                closeSheet();
                                openWith(c.id)
                            }
                        }, {
                            label: t('addPhotoSt'),
                            fn: () => {
                                closeSheet();
                                storyPhoto(c.id)
                            }
                        }, {
                            label: t('addTextSt'),
                            fn: () => {
                                closeSheet();
                                storyText(c.id)
                            }
                        }, {
                            label: t('delContact'),
                            cls: 'red',
                            confirm: 1,
                            fn: () => {
                                W.contacts = W.contacts.filter(x => x !== c);
                                W.chats = W.chats.filter(x => x.cid !== c.id);
                                W.calls = W.calls.filter(x => x.cid !== c.id);
                                W.chats.forEach(x => {
                                    if (x.group)
                                        x.group.members = x.group.members.filter(i => i !== c.id)
                                }
                                );
                                closeSheet();
                                save();
                                render()
                            }
                        }],
                        save: (v, ph) => {
                            Object.assign(c, {
                                name: v.name.trim() || v.phone || t('noName'),
                                phone: v.phone,
                                about: v.about,
                                st: v.st,
                                seen: v.seen,
                                avatar: ph,
                                col: okCol(v.col) ? v.col : ''
                            });
                            if (isNew)
                                W.contacts.push(c)
                        }
                    })
                }
                function profileSheet() {
                    formSheet({
                        title: t('myProfile'),
                        photo: {
                            src: W.me.avatar
                        },
                        fields: [{
                            k: 'name',
                            l: t('fName'),
                            v: W.me.name
                        }, {
                            k: 'about',
                            l: t('fAbout'),
                            v: W.me.about
                        }, {
                            k: 'phone',
                            l: t('fPhoneNum'),
                            v: W.me.phone,
                            ph: '+62 …'
                        }, {
                            k: 'st',
                            l: t('fMyStatus'),
                            v: W.me.st,
                            ph: t('phStory'),
                            chips: t('myStChips')
                        }, {
                            k: 'col',
                            l: t('fCol'),
                            t: 'col',
                            v: W.me.col
                        }],
                        save: (v, ph) => {
                            W.me.col = okCol(v.col) ? v.col : '';
                            Object.assign(W.me, {
                                name: v.name.trim() || t('me'),
                                about: v.about,
                                phone: v.phone,
                                st: v.st,
                                avatar: ph
                            })
                        }
                    })
                }
                function callSheet(k) {
                    if (!W.contacts.length) {
                        toast(t('addContactFirst'));
                        return
                    }
                    const isNew = !k;
                    k = k || {
                        id: uid(),
                        cid: sorted()[0].id,
                        dir: 'in',
                        video: false,
                        when: nowStr()
                    };
                    formSheet({
                        title: isNew ? t('newCall') : t('editCall'),
                        fields: [{
                            k: 'cid',
                            l: t('fContact'),
                            t: 'sel',
                            o: sorted().map(c => [c.id, c.name]),
                            v: k.cid
                        }, {
                            k: 'dir',
                            l: t('fKind'),
                            t: 'sel',
                            o: [['in', t('cIn')], ['out', t('cOut')], ['missed', t('cMissed')]],
                            v: k.dir
                        }, {
                            k: 'video',
                            l: t('fVideo'),
                            t: 'chk',
                            v: k.video
                        }, {
                            k: 'when',
                            l: t('fWhenCall'),
                            v: k.when,
                            chips: t('whenChips')
                        }],
                        extra: isNew ? null : [{
                            label: t('delCall'),
                            cls: 'red',
                            fn: () => {
                                W.calls = W.calls.filter(x => x !== k);
                                closeSheet();
                                save();
                                render()
                            }
                        }],
                        save: v => {
                            Object.assign(k, v);
                            if (isNew)
                                W.calls.unshift(k)
                        }
                    })
                }
                function newGroup() {
                    formSheet({
                        title: t('newGroup'),
                        photo: {
                            src: null,
                            group: true
                        },
                        fields: [{
                            k: 'name',
                            l: t('fGroupName'),
                            v: '',
                            ph: t('fGroupName')
                        }, {
                            k: 'mem',
                            l: t('fMem'),
                            t: 'multi',
                            o: sorted().map(x => [x.id, x.name]),
                            v: []
                        }],
                        save: (v, ph) => {
                            const nm = v.name.trim() || t('newGroup')
                              , ch = {
                                id: uid(),
                                group: {
                                    name: nm,
                                    avatar: ph,
                                    members: v.mem
                                },
                                sub: '',
                                when: '',
                                unread: 0,
                                msgs: [{
                                    id: uid(),
                                    type: 'info',
                                    text: t('groupCreated', nm)
                                }]
                            };
                            W.chats.unshift(ch);
                            nav.tab = 'chats';
                            nav.stack = [{
                                p: 'room',
                                id: ch.id
                            }];
                            sender = 'out';
                            save();
                            render('push');
                            return false
                        }
                    })
                }
                function openWith(cid) {
                    let ch = W.chats.find(x => x.cid === cid);
                    if (!ch) {
                        ch = {
                            id: uid(),
                            cid,
                            sub: '',
                            when: '',
                            unread: 0,
                            msgs: [{
                                id: uid(),
                                type: 'e2e',
                                text: t('e2e')
                            }]
                        };
                        W.chats.unshift(ch);
                        save()
                    }
                    nav.tab = 'chats';
                    nav.stack = [{
                        p: 'room',
                        id: ch.id
                    }];
                    sender = 'out';
                    render('push')
                }
                function compose() {
                    sheet(`<div class="shh"><button data-x>${t('cancel')}</button><b>${t('newChat')}</b><span></span></div><div class="shb"><div class="g"><button class="row" data-new><span class="rb"><span class="nm tint">${t('newContact')}</span></span></button><button class="row" data-ng><span class="rb"><span class="nm tint">${t('newGroup')}</span></span></button></div><div class="g">${sorted().map(c => `<button class="row" data-pick="${c.id}">${av(c.avatar, 40)}<span class="rb"><span class="cn">${esc(c.name)}</span></span></button>`).join('')}</div></div>`, sh => {
                        sh.onclick = e => {
                            if (e.target.closest('[data-x]'))
                                return closeSheet();
                            if (e.target.closest('[data-new]'))
                                return contactSheet();
                            if (e.target.closest('[data-ng]'))
                                return newGroup();
                            const p = e.target.closest('[data-pick]');
                            if (p) {
                                closeSheet();
                                openWith(p.dataset.pick)
                            }
                        }
                    }
                    )
                }

                /* ---------- layar kunci ---------- */
                const WAI = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 4C7 4 3 7.2 3 11.2c0 2.2 1.2 4.2 3.2 5.5-.2 1.2-.8 2.4-1.8 3.1 2.1.1 3.9-.7 4.9-1.8.9.2 1.8.3 2.7.3 5 0 9-3.2 9-7.1S17 4 12 4z"/></svg>`;
                function notifCard(n) {
                    const c = n.cid ? C(n.cid) : null
                      , name = n.name || c?.name || 'WhatsApp'
                      , title = n.group ? `${name} @ ${n.group}` : name
                      , pv = W.lock.preview;
                    const icon = pv ? `<span class="nca">${av(c?.avatar, 38)}<span class="ncb">${WAI}</span></span>` : `<span class="nca"><span class="wai">${WAI}</span></span>`;
                    return `<div class="nc" data-lid="${n.id}">${icon}<span class="nct"><span class="nch"><b>${esc(pv ? title : 'WhatsApp')}</b><time>${esc(n.when)}</time></span><span class="ncm">${esc(pv ? n.text : t('notification'))}</span></span></div>`
                }
                function lockHTML() {
                    const lk = W.lock;
                    return `<div class="lk-top">${I.lock}<div class="lk-date">${esc(lk.date || autoDate())}</div><div class="lk-time">${esc(lk.time || autoLockTime())}</div></div><div class="lk-n">${lk.notifs.map(notifCard).join('')}</div><div class="lk-b"><span class="lk-c">${I.flash}</span><span class="lk-c" style="color:#fff">${I.pcam}</span></div><i class="lk-h"></i>`
                }
                function paintLock() {
                    const el = wa.querySelector('.lock');
                    if (!el)
                        return;
                    el.style.background = wpCss(W.lock.wp).replace(/&quot;/g, '"');
                    el.innerHTML = lockHTML()
                }
                function openLock() {
                    wa.querySelector('.lock')?.remove();
                    const el = document.createElement('div');
                    el.className = 'lock';
                    wa.append(el);
                    paintLock();
                    toast(t('lockHint'));
                    el.addEventListener('click', e => {
                        const c = e.target.closest('[data-lid]');
                        if (c) {
                            lockNotifSheet(W.lock.notifs.find(x => x.id === c.dataset.lid));
                            return
                        }
                        if (RM()) {
                            el.remove();
                            return
                        }
                        el.animate([{
                            opacity: 1,
                            transform: 'none'
                        }, {
                            opacity: 0,
                            transform: 'translateY(-30px)'
                        }], {
                            duration: 260,
                            easing: 'ease-in'
                        }).onfinish = () => el.remove()
                    }
                    )
                }
                function lockNotifSheet(n) {
                    const isNew = !n;
                    n = n || {
                        id: uid(),
                        cid: W.contacts[0]?.id || '',
                        name: '',
                        group: '',
                        text: '',
                        when: t('notifWhen')[0]
                    };
                    formSheet({
                        title: isNew ? t('nAdd') : t('nEdit'),
                        fields: [{
                            k: 'cid',
                            l: t('fFrom'),
                            t: 'sel',
                            o: [['', t('other')], ...sorted().map(c => [c.id, c.name])],
                            v: n.cid || ''
                        }, {
                            k: 'name',
                            l: t('fNameOpt'),
                            v: n.name,
                            ph: C(n.cid)?.name || ''
                        }, {
                            k: 'group',
                            l: t('fGroupOpt'),
                            v: n.group,
                            ph: 'Kos Melati 3B'
                        }, {
                            k: 'text',
                            l: t('nMsg'),
                            v: n.text,
                            t: 'area'
                        }, {
                            k: 'when',
                            l: t('fTime'),
                            v: n.when,
                            chips: t('notifWhen')
                        }],
                        extra: isNew ? null : [{
                            label: t('delete'),
                            cls: 'red',
                            fn: () => {
                                W.lock.notifs = W.lock.notifs.filter(x => x !== n);
                                closeSheet();
                                save();
                                render()
                            }
                        }],
                        save: v => {
                            Object.assign(n, v);
                            if (isNew)
                                W.lock.notifs.push(n)
                        }
                    })
                }

                /* ---------- banner notifikasi ---------- */
                function sendNotif() {
                    const nf = W.notif
                      , ch = W.chats.find(c => c.id === nf.chat) || W.chats[0]
                      , call = nf.kind === 'voice' || nf.kind === 'video';
                    if (!ch) {
                        toast(t('noChats'));
                        return
                    }
                    if (!call && !String(nf.text || '').trim()) {
                        toast(t('nNeedText'));
                        return
                    }
                    nf.chat = ch.id;
                    save();
                    nav = {
                        tab: 'chats',
                        stack: [],
                        flt: nav.flt
                    };
                    render('fade');
                    const d = +nf.delay || 0;
                    if (d)
                        toast(t('tNotifSoon', d));
                    clearTimeout(bnT);
                    const text = nf.text
                      , hold = !!nf.hold
                      , add = !!nf.add
                      , id = ch.id;
                    bnT = setTimeout( () => call ? showCallBanner(id, nf.kind === 'video', hold, add) : showBanner(id, text, hold, add), d ? d * 1000 : 450)
                }
                const XI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>'
                  , OKI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
                function showCallBanner(id, video, hold, add) {
                    const ch = W.chats.find(c => c.id === id);
                    if (!ch)
                        return;
                    if (CALL)
                        closeCall(true);
                    wa.querySelector('.bnr')?.remove();
                    clearTimeout(bnH);
                    const bn = document.createElement('div');
                    bn.className = 'bnr cbn';
                    bn.setAttribute('role', 'button');
                    bn.tabIndex = 0;
                    bn.innerHTML = `<span class="cbt"><small><i class="cbi">${WAI}</i>${esc(t(video ? 'cbVideo' : 'cbVoice'))}</small><b>${esc(chatName(ch))}</b></span><button type="button" class="cbb no" data-cb="no" aria-label="${esc(t('callDecline'))}">${XI}</button><button type="button" class="cbb ok" data-cb="ok" aria-label="${esc(t('callAccept'))}">${OKI}</button>`;
                    wa.append(bn);
                    const gone = (fn) => {
                        clearTimeout(bnH);
                        if (!bn.isConnected)
                            return;
                        if (RM()) {
                            bn.remove();
                            fn && fn();
                            return
                        }
                        bn.animate([{
                            transform: 'none',
                            opacity: 1
                        }, {
                            transform: 'translateY(-140%)',
                            opacity: .6
                        }], {
                            duration: 280,
                            easing: 'ease-in'
                        }).onfinish = () => {
                            bn.remove();
                            fn && fn()
                        }
                    }
                    ;
                    const missed = () => {
                        if (!add || W.prefs.callLog === false)
                            return;
                        ch.msgs.push({
                            id: uid(),
                            side: 'in',
                            from: ch.group ? (ch.group.members[0] || null) : null,
                            kind: 'call',
                            call: {
                                video,
                                missed: true,
                                dur: ''
                            },
                            text: '',
                            time: nowStr(),
                            st: 'read'
                        });
                        if (cur() !== ch)
                            ch.unread = (+ch.unread || 0) + 1;
                        ch.when = '';
                        const i = W.chats.indexOf(ch);
                        if (i > 0) {
                            W.chats.splice(i, 1);
                            W.chats.unshift(ch)
                        }
                        if (!ch.group && ch.cid)
                            W.calls.unshift({
                                id: uid(),
                                cid: ch.cid,
                                dir: 'missed',
                                video,
                                when: nowStr()
                            });
                        save();
                        if (cur() === ch) {
                            newId = ch.msgs.at(-1).id;
                            renderMsgs()
                        } else if (!nav.stack.length && nav.tab === 'chats') {
                            const sc = curPage?.querySelector('.sc')
                              , y = sc ? sc.scrollTop : 0;
                            render();
                            const s2 = curPage?.querySelector('.sc');
                            if (s2)
                                s2.scrollTop = y
                        } else
                            paintTab()
                    }
                    ;
                    const open = (live) => {
                        bn.remove();
                        clearTimeout(bnH);
                        if (cur() !== ch) {
                            ch.unread = 0;
                            nav.tab = 'chats';
                            nav.stack = [{
                                p: 'room',
                                id: ch.id
                            }];
                            sender = 'out';
                            render('fade')
                        }
                        setTimeout( () => {
                            startCall(video, 'incoming');
                            if (live)
                                setCallState('live')
                        }
                        , cur() === ch ? 0 : 60)
                    }
                    ;
                    if (!RM())
                        bn.animate([{
                            transform: 'translateY(-140%)'
                        }, {
                            transform: 'none'
                        }], {
                            duration: 520,
                            easing: 'cubic-bezier(.2,1.2,.4,1)'
                        });
                    bn.addEventListener('click', e => {
                        e.stopPropagation();
                        const b = e.target.closest('[data-cb]');
                        if (b && b.dataset.cb === 'no') {
                            gone(missed);
                            return
                        }
                        open(!!b)
                    }
                    );
                    bnH = setTimeout( () => gone(missed), 30000)
                }
                function showBanner(id, text, hold, add) {
                    const ch = W.chats.find(c => c.id === id);
                    if (!ch)
                        return;
                    const open = cur() === ch;
                    if (add) {
                        const from = ch.group ? (ch.group.members[0] || null) : null;
                        ch.msgs.push({
                            id: uid(),
                            side: 'in',
                            from,
                            text,
                            time: nowStr(),
                            st: 'read'
                        });
                        if (!open)
                            ch.unread = (+ch.unread || 0) + 1;
                        ch.when = '';
                        const i = W.chats.indexOf(ch);
                        if (i > 0) {
                            W.chats.splice(i, 1);
                            W.chats.unshift(ch)
                        }
                        save();
                        if (open) {
                            newId = ch.msgs.at(-1).id;
                            renderMsgs()
                        } else if (!nav.stack.length && nav.tab === 'chats') {
                            const sc = curPage?.querySelector('.sc')
                              , y = sc ? sc.scrollTop : 0;
                            render();
                            const s2 = curPage?.querySelector('.sc');
                            if (s2)
                                s2.scrollTop = y
                        } else
                            paintTab()
                    }
                    if (open)
                        return;
                    wa.querySelector('.bnr')?.remove();
                    clearTimeout(bnH);
                    const who = ch.group && add ? C(ch.group.members[0])?.name : '';
                    const bn = document.createElement('button');
                    bn.className = 'bnr';
                    bn.innerHTML = `${av(chatAv(ch), 40, !!ch.group)}<span class="bnt"><b>${esc(chatName(ch))}</b><span>${who ? esc(who) + ': ' : ''}${esc(text)}</span></span>`;
                    wa.append(bn);
                    const hide = () => {
                        if (!bn.isConnected)
                            return;
                        if (RM()) {
                            bn.remove();
                            return
                        }
                        bn.animate([{
                            transform: 'none',
                            opacity: 1
                        }, {
                            transform: 'translateY(-140%)',
                            opacity: .6
                        }], {
                            duration: 300,
                            easing: 'ease-in'
                        }).onfinish = () => bn.remove()
                    }
                    ;
                    if (!RM())
                        bn.animate([{
                            transform: 'translateY(-140%)'
                        }, {
                            transform: 'none'
                        }], {
                            duration: 520,
                            easing: 'cubic-bezier(.2,1.2,.4,1)'
                        });
                    bn.addEventListener('click', e => {
                        e.stopPropagation();
                        bn.remove();
                        clearTimeout(bnH);
                        ch.unread = 0;
                        save();
                        nav.tab = 'chats';
                        nav.stack = [{
                            p: 'room',
                            id: ch.id
                        }];
                        sender = 'out';
                        render('push')
                    }
                    );
                    if (!hold)
                        bnH = setTimeout(hide, 4000)
                }

                /* ---------- backup ---------- */
                let dlP = null;
                const getDL = () => dlP || (dlP = (window.claude && claude.use) ? claude.use('downloads').catch( () => null) : Promise.resolve(null));
                getDL();
                async function backup() {
                    W.lastBk = Date.now();
                    save();
                    const d = new Date()
                      , name = `seftpages-whatsapp-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`
                      , blob = new Blob([JSON.stringify(W)],{
                        type: 'application/json'
                    });
                    try {
                        const fl = new File([blob],name,{
                            type: 'application/json'
                        });
                        if (navigator.canShare && navigator.share && /Android|iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) && navigator.canShare({
                            files: [fl]
                        })) {
                            await navigator.share({
                                files: [fl],
                                title: name
                            });
                            toast(t('tBackupSaved'));
                            if (document.querySelector('#wa .bkn'))
                                render();
                            return
                        }
                    } catch (e) {
                        if (e && e.name === 'AbortError') {
                            toast(t('tCanceled'));
                            return
                        }
                    }
                    const dl = await getDL();
                    if (dl) {
                        try {
                            await dl.save({
                                filename: name,
                                data: blob
                            });
                            toast(t('tBackupSaved'));
                            if (document.querySelector('#wa .bkn'))
                                render();
                            return
                        } catch (e) {
                            if (e && e.code === 'declined') {
                                toast(t('tCanceled'));
                                return
                            }
                        }
                    }
                    const u = URL.createObjectURL(blob);
                    sheet(`<div class="shh"><button data-x>${t('close')}</button><b>Backup</b><span></span></div><div class="shb"><div class="g"><a class="xb" href="${u}" download="${name}">${t('dlBackup')}</a></div></div>`, sh => {
                        sh.querySelector('[data-x]').onclick = closeSheet
                    }
                    )
                }
                async function restore(fl) {
                    try {
                        const d = JSON.parse(await fl.text());
                        if (!d || d.v !== 2 || !Array.isArray(d.chats) || !Array.isArray(d.contacts))
                            throw 0;
                        W = d;
                        norm();
                        nav = {
                            tab: 'chats',
                            stack: [],
                            flt: 'all'
                        };
                        save();
                        render('fade');
                        toast(t('tRestored'))
                    } catch (e) {
                        toast(t('tBadBackup'))
                    }
                }

                /* ---------- status / story ---------- */
                const STC = ['#7E57C2', '#26A69A', '#EF5350', '#5C6BC0', '#8D6E63', '#EC407A', '#AB47BC', '#FB8C00', '#43A047', '#039BE5', '#37474F'];
                const STF = ['-apple-system,BlinkMacSystemFont,InterWA,system-ui,sans-serif', 'Georgia,"Times New Roman",serif', '"Courier New",ui-monospace,monospace', '"Marker Felt","Comic Sans MS",cursive', 'Impact,"Arial Black",sans-serif'];
                const stList = o => o === 'me' ? W.me.stories : (C(o)?.stories || []);
                const stName = o => o === 'me' ? t('myStatus') : (C(o)?.name || '?');
                const stAv = o => o === 'me' ? W.me.avatar : C(o)?.avatar;
                const stSize = x => {
                    const n = (x || '').length;
                    return n < 40 ? 34 : n < 90 ? 28 : n < 160 ? 23 : 19
                }
                ;
                function stThumb(o, s, cls) {
                    const l = stList(o).at(-1);
                    if (l && l.type === 'img' && okImg(l.img))
                        return `<img class="av ${cls}" src="${l.img}" style="width:${s}px;height:${s}px" alt="">`;
                    if (l && l.type === 'text')
                        return `<span class="av stx ${cls}" style="width:${s}px;height:${s}px;background:${l.bg || STC[0]};font-family:${STF[l.font || 0].replace(/"/g, "'")}">${esc((l.text || '').trim().slice(0, 2))}</span>`;
                    return av(stAv(o), s, 0, cls)
                }
                function overlay(cls, html) {
                    wa.querySelectorAll('.stc,.stv').forEach(x => x.remove());
                    const el = document.createElement('div');
                    el.className = cls;
                    el.innerHTML = html;
                    wa.append(el);
                    if (!RM())
                        el.animate([{
                            opacity: 0,
                            transform: 'scale(.98)'
                        }, {
                            opacity: 1,
                            transform: 'none'
                        }], {
                            duration: 220,
                            easing: 'ease-out'
                        });
                    return el
                }
                function addStory(o, st) {
                    const list = o === 'me' ? W.me.stories : (C(o) && (C(o).stories = C(o).stories || []));
                    if (!list)
                        return;
                    list.push({
                        id: uid(),
                        time: '',
                        views: 0,
                        ...st
                    });
                    if (o !== 'me')
                        C(o).seen = false;
                    save();
                    render()
                }
                function storyText(o) {
                    let ci = Math.floor(Math.random() * STC.length)
                      , fi = 0;
                    const el = overlay('stc', `<div class="stc-top"><button data-sx aria-label="${t('close')}">${I.x}</button><span style="flex:1"></span><button data-sf aria-label="font"><b style="font:700 20px Georgia,serif">T</b></button><button data-sb aria-label="color">${I.palette}</button></div><div class="stc-mid"><div class="stt" contenteditable="true" data-ph="${esc(t('typeStatus'))}"></div></div><div class="stc-bot"><span class="stw">${esc(stName(o))}</span><button class="stsend" aria-label="send">${I.send}</button></div>`);
                    const tx = el.querySelector('.stt')
                      , paint = () => {
                        el.style.background = STC[ci];
                        tx.style.fontFamily = STF[fi]
                    }
                    ;
                    paint();
                    setTimeout( () => tx.focus(), 260);
                    tx.addEventListener('input', () => {
                        tx.style.fontSize = stSize(tx.innerText) + 'px'
                    }
                    );
                    el.addEventListener('mousedown', e => {
                        if (e.target.closest('[data-sf],[data-sb]'))
                            e.preventDefault()
                    }
                    );
                    el.addEventListener('click', e => {
                        if (e.target.closest('[data-sx]'))
                            return el.remove();
                        if (e.target.closest('[data-sb]')) {
                            ci = (ci + 1) % STC.length;
                            paint();
                            return
                        }
                        if (e.target.closest('[data-sf]')) {
                            fi = (fi + 1) % STF.length;
                            paint();
                            return
                        }
                        if (e.target.closest('.stsend')) {
                            const v = tx.innerText.trim();
                            if (!v) {
                                tx.focus();
                                return
                            }
                            el.remove();
                            addStory(o, {
                                type: 'text',
                                text: v,
                                bg: STC[ci],
                                font: fi
                            })
                        }
                    }
                    )
                }
                function storyPhoto(o) {
                    pickFile(async fl => {
                        let r;
                        try {
                            r = await readImg(fl, 1080)
                        } catch (e) {
                            toast(t('tBadPhoto'));
                            return
                        }
                        const el = overlay('stc ph', `<div class="stc-top"><button data-sx aria-label="${t('close')}">${I.x}</button><span style="flex:1"></span><span class="stw">${esc(stName(o))}</span></div><div class="stc-mid"><img src="${r.src}" alt=""></div><div class="stc-bot"><input class="stcap" placeholder="${esc(t('addCaption'))}"><button class="stsend" aria-label="send">${I.send}</button></div>`);
                        el.addEventListener('click', e => {
                            if (e.target.closest('[data-sx]'))
                                return el.remove();
                            if (e.target.closest('.stsend')) {
                                const cap = el.querySelector('.stcap').value.trim();
                                el.remove();
                                addStory(o, {
                                    type: 'img',
                                    img: r.src,
                                    iw: r.w,
                                    ih: r.h,
                                    text: cap
                                })
                            }
                        }
                        )
                    }
                    )
                }
                function myStoryMenu() {
                    const has = W.me.stories.length;
                    actions([...(has ? [[t('myStories'), () => viewStory('me')]] : []), [t('addPhotoSt'), () => storyPhoto('me')], [t('addTextSt'), () => storyText('me')]])
                }
                let SV = null;
                function viewStory(o, idx=0) {
                    if (!stList(o).length)
                        return;
                    if (SV) {
                        clearTimeout(SV.tm);
                        SV = null
                    }
                    const el = overlay('stv', '');
                    SV = {
                        o,
                        idx,
                        el,
                        t0: 0,
                        left: 5000,
                        tm: 0,
                        paused: false
                    };
                    if (o !== 'me') {
                        const c = C(o);
                        if (c) {
                            c.seen = true;
                            save()
                        }
                    }
                    paintStory();
                    let downT = 0
                      , downX = 0;
                    el.addEventListener('pointerdown', e => {
                        if (e.target.closest('button,.stv-f'))
                            return;
                        downT = Date.now();
                        downX = e.clientX;
                        pauseStory()
                    }
                    );
                    el.addEventListener('pointerup', e => {
                        if (e.target.closest('button,.stv-f') || !downT)
                            return;
                        const held = Date.now() - downT > 280;
                        downT = 0;
                        if (held) {
                            resumeStory();
                            return
                        }
                        const x = downX - el.getBoundingClientRect().left;
                        stepStory(x < el.clientWidth * .3 ? -1 : 1)
                    }
                    );
                    el.addEventListener('click', e => {
                        if (e.target.closest('[data-vx]')) {
                            closeViewer();
                            return
                        }
                        if (e.target.closest('[data-vm]')) {
                            pauseStory();
                            storyMenu();
                            return
                        }
                        const lk = e.target.closest('[data-lk]');
                        if (lk && SV) {
                            const s = stList(SV.o)[SV.idx];
                            if (s) {
                                s.liked = !s.liked;
                                save();
                                lk.classList.toggle('on', s.liked);
                                lk.innerHTML = s.liked ? I.heartF : I.heart
                            }
                            return
                        }
                        const qe = e.target.closest('[data-qe]');
                        if (qe) {
                            e.preventDefault();
                            sendSR(qe.dataset.qe);
                            return
                        }
                        if (e.target.closest('[data-sgo]')) {
                            const i = el.querySelector('.stv-in');
                            sendSR(i ? i.value : '');
                            return
                        }
                        if (e.target.closest('[data-rp]'))
                            toast(t('decor'))
                    }
                    );
                    el.addEventListener('focusin', e => {
                        if (e.target.matches('.stv-in'))
                            pauseStory()
                    }
                    );
                    el.addEventListener('focusout', e => {
                        if (e.target.matches('.stv-in') && !e.target.value.trim() && !el.querySelector('.sheet'))
                            setTimeout( () => {
                                if (SV && document.activeElement?.className !== 'stv-in')
                                    resumeStory()
                            }
                            , 60)
                    }
                    );
                    el.addEventListener('input', e => {
                        if (e.target.matches('.stv-in'))
                            e.target.closest('.stv-row').classList.toggle('typing', !!e.target.value.trim())
                    }
                    );
                    el.addEventListener('mousedown', e => {
                        if (e.target.closest('[data-sgo],[data-qe]'))
                            e.preventDefault()
                    }
                    );
                    el.addEventListener('keydown', e => {
                        if (e.target.matches('.stv-in') && e.key === 'Enter' && !e.isComposing) {
                            e.preventDefault();
                            sendSR(e.target.value)
                        }
                    }
                    )
                }
                function sendSR(v) {
                    if (!SV)
                        return;
                    v = String(v || '').trim();
                    const inp = SV.el.querySelector('.stv-in');
                    if (!v) {
                        inp && inp.focus();
                        return
                    }
                    const {o, idx} = SV
                      , s = stList(o)[idx];
                    if (!s)
                        return;
                    if (inp) {
                        inp.value = '';
                        inp.closest('.stv-row').classList.remove('typing');
                        inp.blur()
                    }
                    storyReply(o, s, v).then( () => {
                        toast(t('stReplied'));
                        resumeStory()
                    }
                    )
                }
                function thumbOf(src, max) {
                    return new Promise(res => {
                        const im = new Image();
                        im.onload = () => {
                            const r = Math.min(1, max / Math.max(im.width, im.height))
                              , c = document.createElement('canvas');
                            c.width = Math.max(1, Math.round(im.width * r));
                            c.height = Math.max(1, Math.round(im.height * r));
                            c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
                            res(c.toDataURL('image/jpeg', .72))
                        }
                        ;
                        im.onerror = () => res('');
                        im.src = src
                    }
                    )
                }
                async function storyReply(o, s, text, opt={}) {
                    const cid = opt.cid || o;
                    let ch = W.chats.find(x => x.cid === cid && !x.group);
                    if (!ch) {
                        ch = {
                            id: uid(),
                            cid,
                            sub: '',
                            when: '',
                            unread: 0,
                            msgs: [{
                                id: uid(),
                                type: 'e2e',
                                text: t('e2e')
                            }]
                        };
                        W.chats.unshift(ch)
                    }
                    const sq = {
                        o,
                        id: s.id,
                        type: s.type === 'img' ? 'img' : 'text',
                        text: String(s.text || '').slice(0, 200),
                        bg: s.bg || '',
                        font: s.font || 0,
                        img: s.type === 'img' && okImg(s.img) ? await thumbOf(s.img, 160) : ''
                    };
                    const out = opt.side !== 'in';
                    ch.msgs.push({
                        id: uid(),
                        side: out ? 'out' : 'in',
                        from: null,
                        text,
                        time: opt.time || nowStr(),
                        st: W.prefs.blue ? 'read' : 'recv',
                        sq
                    });
                    if (!out)
                        ch.unread = (+ch.unread || 0) + 1;
                    ch.when = '';
                    const i = W.chats.indexOf(ch);
                    if (i > 0) {
                        W.chats.splice(i, 1);
                        W.chats.unshift(ch)
                    }
                    save();
                    return ch
                }
                function openSq(k) {
                    const [o,id] = k.split('|')
                      , list = o === 'me' ? W.me.stories : (C(o)?.stories || [])
                      , i = list.findIndex(x => x.id === id);
                    if (i < 0) {
                        toast(t('stGone'));
                        return
                    }
                    viewStory(o, i)
                }
                function replyFromSheet(s) {
                    if (!W.contacts.length) {
                        toast(t('noContactsYet'));
                        resumeStory();
                        return
                    }
                    formSheet({
                        title: t('stAddReply'),
                        fields: [{
                            k: 'who',
                            l: t('fFrom'),
                            t: 'sel',
                            o: W.contacts.map(c => [c.id, c.name || c.phone || '~']),
                            v: W.contacts[0].id
                        }, {
                            k: 'text',
                            l: t('fText'),
                            v: '',
                            t: 'area'
                        }, {
                            k: 'time',
                            l: t('fTime'),
                            v: nowStr()
                        }],
                        save: v => {
                            const tx = (v.text || '').trim();
                            if (!tx) {
                                toast(t('typeReply'));
                                setTimeout(resumeStory, 0);
                                return false
                            }
                            storyReply('me', s, tx, {
                                cid: v.who,
                                side: 'in',
                                time: (v.time || '').trim() || nowStr()
                            }).then( () => toast(t('stReplyAdded')));
                            setTimeout(resumeStory, 0);
                            return false
                        }
                    })
                }
                function paintStory() {
                    if (!SV)
                        return;
                    const {o, idx, el} = SV
                      , list = stList(o)
                      , s = list[idx];
                    if (!s) {
                        closeViewer();
                        return
                    }
                    const ph = s.type === 'img'
                      , port = !s.iw || s.ih / s.iw >= 1.4
                      , n = (s.text || '').length;
                    el.classList.toggle('ph', ph);
                    const body = ph ? (okImg(s.img) ? `<img src="${s.img}" class="${port ? 'cv' : ''}" alt="">` : '') : `<div class="stv-txt" style="font-family:${STF[s.font || 0].replace(/"/g, "'")};font-size:${n < 40 ? 32 : n < 100 ? 26 : n < 220 ? 22 : 19}px">${esc(s.text)}</div>`;
                    el.style.background = ph ? '#000' : (s.bg || STC[0]);
                    const foot = o === 'me' ? `<span class="stv-eye">${I.eye} ${esc(t('views', +s.views || 0))}</span>` : `<div class="stv-row"><label class="stv-r"><input class="stv-in" enterkeyhint="send" autocomplete="off" maxlength="1000" placeholder="${esc(t('reply'))}"><em data-qe="😍">😍</em><em data-qe="😂">😂</em><em data-qe="😮">😮</em></label><button class="stv-btn stv-go" data-sgo aria-label="send">${I.send}</button>${ph ? '' : `<button class="stv-btn" data-rp aria-label="repost">${I.repost}</button>`}<button class="stv-btn${s.liked ? ' on' : ''}" data-lk aria-label="like">${s.liked ? I.heartF : I.heart}</button></div>`;
                    el.innerHTML = `<div class="stv-c">${body}</div><div class="stv-bars">${list.map( (_, i) => `<i><b style="width:${i < idx ? 100 : 0}%"></b></i>`).join('')}</div><div class="stv-h"><button class="bk" data-vx aria-label="${t('close')}">${I.back}</button>${av(stAv(o), 38)}<span class="stv-n"><b>${esc(o === 'me' ? t('you') : stName(o))}</b><small>${esc(s.time || t('justNow'))}</small></span><button class="mo" data-vm aria-label="menu">${I.more}</button></div><div class="stv-sp"></div><div class="stv-f">${ph && s.text ? `<div class="stv-cap">${esc(s.text)}</div>` : ''}${foot}</div>`;
                    SV.left = 5000;
                    SV.paused = true;
                    resumeStory()
                }
                function bar() {
                    return SV && SV.el.querySelectorAll('.stv-bars b')[SV.idx]
                }
                function resumeStory() {
                    if (!SV || !SV.paused)
                        return;
                    SV.paused = false;
                    const b = bar();
                    if (!b)
                        return;
                    b.style.transition = 'none';
                    b.offsetWidth;
                    b.style.transition = `width ${SV.left}ms linear`;
                    b.style.width = '100%';
                    SV.t0 = Date.now();
                    clearTimeout(SV.tm);
                    SV.tm = setTimeout( () => stepStory(1), SV.left)
                }
                function pauseStory() {
                    if (!SV || SV.paused)
                        return;
                    SV.paused = true;
                    clearTimeout(SV.tm);
                    SV.left = Math.max(250, SV.left - (Date.now() - SV.t0));
                    const b = bar();
                    if (b) {
                        const w = b.getBoundingClientRect().width / Math.max(1, b.parentNode.getBoundingClientRect().width) * 100;
                        b.style.transition = 'none';
                        b.style.width = w + '%'
                    }
                }
                function stepStory(d) {
                    if (!SV)
                        return;
                    clearTimeout(SV.tm);
                    const n = SV.idx + d
                      , len = stList(SV.o).length;
                    if (n >= len) {
                        closeViewer();
                        return
                    }
                    SV.idx = Math.max(0, n);
                    paintStory()
                }
                function closeViewer() {
                    if (!SV)
                        return;
                    clearTimeout(SV.tm);
                    const el = SV.el;
                    SV = null;
                    el.remove();
                    render()
                }
                function storyMenu() {
                    if (!SV)
                        return;
                    const {o, idx} = SV
                      , list = stList(o)
                      , s = list[idx];
                    actions([...(o === 'me' ? [[t('stAddReply'), () => replyFromSheet(s)]] : []), [t('editStory'), () => editStory(s)], [t('addPhotoSt'), () => {
                        closeViewer();
                        storyPhoto(o)
                    }
                    ], [t('addTextSt'), () => {
                        closeViewer();
                        storyText(o)
                    }
                    ], [t('delStory'), () => {
                        list.splice(idx, 1);
                        save();
                        if (!list.length) {
                            closeViewer();
                            return
                        }
                        SV.idx = Math.min(idx, list.length - 1);
                        paintStory()
                    }
                    ]], null, resumeStory)
                }
                function editStory(s) {
                    const f = [{
                        k: 'time',
                        l: t('fTime'),
                        v: s.time,
                        ph: t('justNow'),
                        chips: t('stTimeChips')
                    }, {
                        k: 'text',
                        l: s.type === 'img' ? t('fCaption') : t('fText'),
                        v: s.text,
                        t: 'area'
                    }];
                    if (SV && SV.o === 'me')
                        f.push({
                            k: 'views',
                            l: t('fViews'),
                            v: s.views || 0,
                            num: 1
                        });
                    formSheet({
                        title: t('editStory'),
                        fields: f,
                        save: v => {
                            s.time = v.time;
                            if (v.text.trim() || s.type === 'img')
                                s.text = v.text;
                            if ('views' in v)
                                s.views = Math.max(0, parseInt(v.views) || 0);
                            setTimeout( () => paintStory(), 0);
                            return false
                        }
                    })
                }

                /* ---------- panggilan, voice note, video bulat ---------- */
                const callTitle = c => c.video ? (c.missed ? t('missedVideo') : t('videoCall')) : (c.missed ? t('missedVoice') : t('voiceCall'));
                const durSec = x => {
                    const m = /(\d+)[:.](\d{1,2})/.exec(x || '');
                    return m ? (+m[1]) * 60 + (+m[2]) : (parseInt(x) || 0)
                }
                ;
                const fmtDur = n => Math.floor(n / 60) + (W.prefs.dot ? '.' : ':') + pad(Math.floor(n % 60));
                const durLbl = x => String(x || '0:00').replace(/^(\d+)[:.](\d\d)$/, (_, a, b) => a + (W.prefs.dot ? '.' : ':') + b);
                let VP = null
                  , REC = null;
                function vbar(id, f) {
                    const b = R && R.querySelector(`[data-mid="${id}"]`);
                    if (!b)
                        return;
                    const bs = b.querySelectorAll('.vw i')
                      , n = Math.round(f * bs.length);
                    bs.forEach( (x, i) => x.classList.toggle('on', i < n));
                    const w = b.querySelector('.vw');
                    if (w)
                        w.style.setProperty('--p', f);
                    const d = b.querySelector('.vdur');
                    if (d && VP)
                        d.textContent = fmtDur(VP.total * f)
                }
                function stopVoice() {
                    if (!VP)
                        return;
                    const {id, audio, tm, label} = VP;
                    audio && audio.pause();
                    clearInterval(tm);
                    VP = null;
                    const b = R && R.querySelector(`[data-mid="${id}"]`);
                    if (b) {
                        const p = b.querySelector('.vplay');
                        if (p)
                            p.innerHTML = I.playS;
                        b.querySelectorAll('.vw i').forEach(x => x.classList.remove('on'));
                        b.querySelector('.vw')?.style.setProperty('--p', 0);
                        const d = b.querySelector('.vdur');
                        if (d)
                            d.textContent = label
                    }
                }
                function playVoice(id) {
                    const ch = cur()
                      , m = ch && ch.msgs.find(x => x.id === id);
                    if (!m)
                        return;
                    if (VP && VP.id === id) {
                        stopVoice();
                        return
                    }
                    stopVoice();
                    const total = Math.max(1, durSec(m.voice?.dur));
                    const p = R.querySelector(`[data-mid="${id}"] .vplay`);
                    if (p)
                        p.innerHTML = I.pauseS;
                    if (m.side === 'in' && !m.voice?.played) {
                        m.voice = {
                            ...(m.voice || {}),
                            played: true
                        };
                        save();
                        R.querySelector(`[data-mid="${id}"] .vmic`)?.classList.add('pl')
                    }
                    VP = {
                        id,
                        t0: Date.now(),
                        total,
                        label: m.voice?.dur || '0:00'
                    };
                    if (m.voice?.audio) {
                        const a = new Audio(m.voice.audio);
                        VP.audio = a;
                        a.onended = stopVoice;
                        a.play().catch( () => {}
                        );
                        VP.tm = setInterval( () => {
                            const d = isFinite(a.duration) && a.duration > 0 ? a.duration : total;
                            vbar(id, Math.min(1, a.currentTime / d))
                        }
                        , 100)
                    } else
                        VP.tm = setInterval( () => {
                            const f = (Date.now() - VP.t0) / 1000 / total;
                            if (f >= 1) {
                                stopVoice();
                                return
                            }
                            vbar(id, f)
                        }
                        , 100)
                }
                function manualVoice() {
                    const m = pushMsg({
                        kind: 'voice',
                        voice: {
                            dur: fmtDur(12)
                        }
                    });
                    editMsg(m.id)
                }
                async function startRec() {
                    if (REC)
                        return;
                    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
                        toast(t('micDenied'));
                        manualVoice();
                        return
                    }
                    let stream;
                    try {
                        stream = await navigator.mediaDevices.getUserMedia({
                            audio: true
                        })
                    } catch (e) {
                        toast(t('micDenied'));
                        manualVoice();
                        return
                    }
                    const ft = q('.ft');
                    if (!ft) {
                        stream.getTracks().forEach(x => x.stop());
                        return
                    }
                    const rec = new MediaRecorder(stream)
                      , chunks = [];
                    rec.ondataavailable = e => {
                        if (e.data && e.data.size)
                            chunks.push(e.data)
                    }
                    ;
                    const st = {
                        rec,
                        stream,
                        chunks,
                        t0: Date.now(),
                        send: false,
                        chat: cur().id
                    };
                    REC = st;
                    rec.onstop = () => {
                        clearInterval(st.tm);
                        stream.getTracks().forEach(x => x.stop());
                        if (REC === st)
                            REC = null;
                        q('.ft')?.classList.remove('rec');
                        if (!st.send)
                            return;
                        const sec = Math.max(1, Math.round((Date.now() - st.t0) / 1000))
                          , fr = new FileReader();
                        fr.onload = () => {
                            if (cur()?.id !== st.chat)
                                return;
                            pushMsg({
                                kind: 'voice',
                                voice: {
                                    dur: fmtDur(sec),
                                    audio: fr.result
                                }
                            })
                        }
                        ;
                        fr.readAsDataURL(new Blob(chunks,{
                            type: rec.mimeType || 'audio/webm'
                        }))
                    }
                    ;
                    rec.start();
                    ft.classList.add('rec');
                    const lab = q('.rect');
                    if (lab)
                        lab.textContent = '0:00';
                    st.tm = setInterval( () => {
                        const x = (Date.now() - st.t0) / 1000;
                        if (lab)
                            lab.textContent = fmtDur(x);
                        if (x >= 60) {
                            toast(t('recMax'));
                            stopRec(true)
                        }
                    }
                    , 250)
                }
                function stopRec(send) {
                    if (!REC)
                        return;
                    const st = REC;
                    st.send = send;
                    st.t1 = Date.now();
                    if (st.rec.state !== 'inactive')
                        st.rec.stop();
                    else {
                        REC = null
                    }
                }
                function pickVnote() {
                    pickFile(async fl => {
                        try {
                            const r = await readImg(fl, 640);
                            pushMsg({
                                kind: 'vnote',
                                vnote: {
                                    img: r.src,
                                    dur: '0:15'
                                }
                            })
                        } catch (e) {
                            toast(t('tBadPhoto'))
                        }
                    }
                    )
                }

                /* ---------- geser baris chat ---------- */
                let rs = null
                  , openRow = null
                  , rowSwAt = 0;
                function setRow(el, x, anim) {
                    const r = el.querySelector('.cr');
                    if (!r)
                        return;
                    r.style.transition = anim ? 'transform .38s cubic-bezier(.32,.72,0,1)' : 'none';
                    r.style.transform = x ? `translate3d(${x}px,0,0)` : '';
                    el.classList.toggle('opl', x > 0);
                    el.classList.toggle('opr', x < 0);
                    el._x = x
                }
                function closeRow() {
                    if (openRow) {
                        setRow(openRow, 0, true);
                        openRow = null;
                        return true
                    }
                    return false
                }
                wa.addEventListener('pointerdown', e => {
                    const el = e.target.closest('.swc');
                    if (!el) {
                        if (openRow && !e.target.closest('.swa')) {
                            closeRow();
                            rowSwAt = Date.now()
                        }
                        return
                    }
                    if (e.target.closest('.swa'))
                        return;
                    if (openRow && openRow !== el) {
                        closeRow();
                        rowSwAt = Date.now()
                    }
                    rs = {
                        el,
                        x: e.clientX,
                        y: e.clientY,
                        base: el._x || 0,
                        on: false,
                        dx: el._x || 0
                    }
                }
                );
                wa.addEventListener('pointermove', e => {
                    if (!rs)
                        return;
                    const dx = e.clientX - rs.x
                      , dy = e.clientY - rs.y;
                    if (!rs.on) {
                        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
                            rs = null;
                            return
                        }
                        if (Math.abs(dx) > 8)
                            rs.on = true;
                        else
                            return
                    }
                    const zk = +getComputedStyle(wa).getPropertyValue('--fsk') || 1
                      , SWW = 88;
                    let x = rs.base + dx / zk;
                    if (Math.abs(x) > SWW)
                        x = Math.sign(x) * (SWW + (Math.abs(x) - SWW) * .3);
                    rs.dx = x;
                    setRow(rs.el, x, false)
                }
                );
                const rowEnd = () => {
                    if (!rs)
                        return;
                    const x = rs;
                    rs = null;
                    if (!x.on)
                        return;
                    rowSwAt = Date.now();
                    const to = x.dx > 40 ? 88 : x.dx < -40 ? -88 : 0;
                    setRow(x.el, to, true);
                    openRow = to ? x.el : null
                }
                ;
                wa.addEventListener('pointerup', rowEnd);
                wa.addEventListener('pointercancel', rowEnd);
                function delChat(id) {
                    const el = stage.querySelector(`.swc[data-cid="${id}"]`)
                      , done = () => {
                        W.chats = W.chats.filter(c => c.id !== id);
                        openRow = null;
                        save();
                        render()
                    }
                    ;
                    if (!el || RM()) {
                        done();
                        return
                    }
                    el.style.height = el.offsetHeight + 'px';
                    el.animate([{
                        height: el.offsetHeight + 'px',
                        opacity: 1
                    }, {
                        height: '0px',
                        opacity: 0
                    }], {
                        duration: 300,
                        easing: 'cubic-bezier(.32,.72,0,1)'
                    }).onfinish = done
                }

                /* ---------- Akun Google + Google Drive (izin drive.file: cuma file yang dibuat situs ini) ---------- */
                const GCID = 'ISI_CLIENT_ID_GOOGLE_MILIKMU.apps.googleusercontent.com';
                // Client ID OAuth milik pemilik SeftPages. Ganti placeholder ini dengan Client ID milikmu.
                const GDN = 'SeftPages - WhatsApp backup.json'
                  , GDK = 'seftpages.gd'
                  , GDTK = 'seftpages.gdt'
                  , GDF = 'https://www.googleapis.com/auth/drive.file'
                  , GDS = 'openid email profile ' + GDF;
                const GLOGO = '<svg class="glogo" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9h-4v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.4 14.4a7.2 7.2 0 0 1 0-4.7V6.6h-4a12 12 0 0 0 0 10.8z"/><path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z"/></svg>';
                const gdState = () => {
                    try {
                        return JSON.parse(localStorage.getItem(GDK)) || {}
                    } catch (e) {
                        return {}
                    }
                }
                ;
                const gdSet = o => {
                    try {
                        localStorage.setItem(GDK, JSON.stringify({
                            ...gdState(),
                            ...o
                        }))
                    } catch (e) {}
                }
                ;
                const gdPic = (s, cls='') => {
                    const gs = gdState()
                      , p = gs.pic;
                    return typeof p === 'string' && /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//.test(p) ? `<img class="av gpic ${cls}" src="${esc(p)}" referrerpolicy="no-referrer" alt="" style="width:${s}px;height:${s}px">` : `<span class="av gpic gini ${cls}" style="width:${s}px;height:${s}px;font-size:${Math.round(s * .45)}px">${esc(((gs.name || gs.email || '?').trim()[0] || '?').toUpperCase())}</span>`
                }
                ;
                const GD = {
                    tok: null,
                    exp: 0,
                    file: null,
                    lib: null,
                    busy: false,
                    tm: 0,
                    init() {
                        try {
                            const o = JSON.parse(localStorage.getItem(GDTK) || 'null');
                            if (o && o.tok && +o.exp > Date.now() + 60e3) {
                                this.tok = o.tok;
                                this.exp = +o.exp
                            }
                        } catch (e) {}
                    },
                    keep() {
                        try {
                            localStorage.setItem(GDTK, JSON.stringify({
                                tok: this.tok,
                                exp: this.exp
                            }))
                        } catch (e) {}
                    },
                    drop() {
                        this.tok = null;
                        this.exp = 0;
                        try {
                            localStorage.removeItem(GDTK)
                        } catch (e) {}
                    },
                    load() {
                        return this.lib || (this.lib = new Promise( (res, rej) => {
                            if (window.google && google.accounts && google.accounts.oauth2)
                                return res();
                            const sc = document.createElement('script');
                            sc.src = 'https://accounts.google.com/gsi/client';
                            sc.async = true;
                            sc.onload = () => res();
                            sc.onerror = () => {
                                GD.lib = null;
                                rej(new Error('gsi'))
                            }
                            ;
                            document.head.append(sc)
                        }
                        ))
                    },
                    ok() {
                        return !!this.tok && Date.now() < this.exp - 60e3
                    },
                    ask() {
                        return new Promise( (res, rej) => {
                            if (!(window.google && google.accounts && google.accounts.oauth2)) {
                                this.load().catch( () => {}
                                );
                                return rej(Object.assign(new Error('wait'), {
                                    wait: 1
                                }))
                            }
                            const o2 = google.accounts.oauth2
                              , c = o2.initTokenClient({
                                client_id: GCID,
                                scope: GDS,
                                include_granted_scopes: true,
                                callback: r => {
                                    if (!r || r.error)
                                        return rej(r || new Error('x'));
                                    if (o2.hasGrantedAllScopes && !o2.hasGrantedAllScopes(r, GDF))
                                        return rej(Object.assign(new Error('scope'), {
                                            scope: 1
                                        }));
                                    this.tok = r.access_token;
                                    this.exp = Date.now() + (+r.expires_in || 3600) * 1000;
                                    this.keep();
                                    res(this.tok)
                                }
                                ,
                                error_callback: e => rej(Object.assign(e || new Error('x'), {
                                    closed: 1
                                }))
                            });
                            const em = gdState().email;
                            c.requestAccessToken(em ? {
                                prompt: '',
                                login_hint: em
                            } : {
                                prompt: 'select_account'
                            })
                        }
                        )
                    }
                };
                GD.init();
                async function gdFetch(url, opt={}) {
                    let r;
                    try {
                        r = await fetch(url, {
                            ...opt,
                            headers: {
                                ...(opt.headers || {}),
                                Authorization: 'Bearer ' + GD.tok
                            }
                        })
                    } catch (e) {
                        throw Object.assign(new Error('net'), {
                            code: 'net'
                        })
                    }
                    if (r.status === 401) {
                        GD.drop();
                        throw Object.assign(new Error('auth'), {
                            auth: 1,
                            code: '401'
                        })
                    }
                    if (!r.ok) {
                        let why = '';
                        try {
                            const j = await r.json()
                              , er = j && j.error || {};
                            why = (er.errors && er.errors[0] && er.errors[0].reason) || (er.details && er.details.find(d => d.reason) || {}).reason || er.status || ''
                        } catch (e) {}
                        throw Object.assign(new Error('http ' + r.status), {
                            code: r.status + (why ? ' ' + why : ''),
                            api: /accessNotConfigured|SERVICE_DISABLED/i.test(why)
                        })
                    }
                    return r
                }
                async function gdMe() {
                    try {
                        const r = await gdFetch('https://www.googleapis.com/oauth2/v3/userinfo');
                        const u = await r.json();
                        gdSet({
                            name: u.name || u.given_name || '',
                            first: u.given_name || '',
                            email: u.email || '',
                            pic: u.picture || ''
                        })
                    } catch (e) {}
                }
                async function gdFind() {
                    const q = encodeURIComponent(`name='${GDN.replace(/'/g, "\\'")}' and trashed=false`);
                    const r = await gdFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&fields=files(id,modifiedTime,size)&pageSize=5&spaces=drive`);
                    const j = await r.json();
                    return (j.files && j.files[0]) || null
                }
                async function gdUpload() {
                    const body = JSON.stringify(W);
                    let f = GD.file || await gdFind();
                    if (body.length > 4e6) {
                        /* lebih dari ~4 MB (banyak foto): pakai unggahan resumable, karena unggahan biasa dibatasi 5 MB */
                        const ses = await gdFetch(f ? `https://www.googleapis.com/upload/drive/v3/files/${f.id}?uploadType=resumable&fields=id,modifiedTime` : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,modifiedTime', {
                            method: f ? 'PATCH' : 'POST',
                            headers: {
                                'Content-Type': 'application/json; charset=UTF-8',
                                'X-Upload-Content-Type': 'application/json'
                            },
                            body: f ? '{}' : JSON.stringify({
                                name: GDN,
                                mimeType: 'application/json'
                            })
                        });
                        const loc = ses.headers.get('Location');
                        if (!loc)
                            throw Object.assign(new Error('big'), {
                                code: 'big'
                            });
                        const r = await fetch(loc, {
                            method: 'PUT',
                            headers: {
                                'Content-Type': 'application/json'
                            },
                            body
                        });
                        if (!r.ok)
                            throw Object.assign(new Error('http ' + r.status), {
                                code: r.status + ' upload'
                            });
                        f = await r.json()
                    } else if (f) {
                        const r = await gdFetch(`https://www.googleapis.com/upload/drive/v3/files/${f.id}?uploadType=media&fields=id,modifiedTime`, {
                            method: 'PATCH',
                            headers: {
                                'Content-Type': 'application/json'
                            },
                            body
                        });
                        f = await r.json()
                    } else {
                        const b = 'pgtna' + Date.now();
                        const r = await gdFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'multipart/related; boundary=' + b
                            },
                            body: `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({
                                name: GDN,
                                mimeType: 'application/json'
                            })}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`
                        });
                        f = await r.json()
                    }
                    GD.file = f;
                    W.lastBk = Date.now();
                    gdSet({
                        on: 1,
                        last: Date.now(),
                        err: ''
                    });
                    gdHome()
                }
                async function gdDownload(f) {
                    const r = await gdFetch(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`);
                    const d = await r.json();
                    if (!d || d.v !== 2 || !Array.isArray(d.chats) || !Array.isArray(d.contacts))
                        throw new Error('bad');
                    return d
                }
                const gdWhen = ts => {
                    const d = new Date(ts)
                      , n = new Date()
                      , same = d.toDateString() === n.toDateString();
                    return (same ? '' : `${d.getDate()}/${d.getMonth() + 1} `) + pad(d.getHours()) + (W.prefs.dot ? '.' : ':') + pad(d.getMinutes())
                }
                ;
                const gdDirty = () => {
                    const gs = gdState();
                    return !!gs.on && (+W._ts || 0) > (+gs.last || 0) + 1500
                }
                ;
                function gdStatus() {
                    const gs = gdState();
                    if (!gs.on)
                        return '';
                    if (gs.err && gdDirty())
                        return t('gdBad') + ' (' + gs.err + ')';
                    return gs.last ? t('gdLast', gdWhen(gs.last)) : t('gdNever')
                }
                /* baris akun di Pengaturan (di bawah profil) */
                function gdRow() {
                    if (!GCID)
                        return '';
                    const gs = gdState();
                    if (!gs.on)
                        return `<div class="g"><button class="row gacc" data-act="gdon"><span class="gic">${GLOGO}</span><span class="rb"><span class="rc"><span class="nm">${esc(t('gdOn'))}</span><span class="pv">${esc(t('gdOnS'))}</span></span>${I.chev}</span></button></div>`;
                    const warn = !GD.ok() && gdDirty();
                    return `<div class="g"><button class="row gacc" data-act="sub" data-p="data">${gdPic(40)}<span class="rb"><span class="rc"><span class="nm">${esc(gs.name || gs.email || t('gdT'))}</span><span class="pv${warn ? ' gwarn' : ''}">${esc(warn ? t('gdExp') : (gs.email || gdStatus()))}</span></span>${I.chev}</span></button></div>`
                }
                /* blok di Pengaturan → Penyimpanan dan data */
                function gdBlock() {
                    if (!GCID)
                        return '';
                    const gs = gdState()
                      , on = !!gs.on;
                    const row = (act, label, cls='tint') => `<button class="row" data-act="${act}"><span class="rb"><span class="nm ${cls}">${esc(label)}</span></span></button>`;
                    if (!on)
                        return `<p class="sec">${esc(t('gdAcc'))}</p><div class="g"><button class="row gacc" data-act="gdon"><span class="gic">${GLOGO}</span><span class="rb"><span class="nm tint">${esc(t('gdOn'))}</span></span></button></div><p class="foot" style="margin:6px 0 0">${esc(t('gdFoot'))}</p>`;
                    const warn = !GD.ok() && gdDirty();
                    return `<p class="sec">${esc(t('gdAcc'))}</p><div class="g"><div class="row gdh">${gdPic(44)}<span class="rb"><span class="rc"><span class="nm" style="font-weight:600">${esc(gs.name || t('gdT'))}</span><span class="pv">${esc(gs.email || '')}</span><small class="gds${warn ? ' gwarn' : ''}">${esc(warn ? t('gdExp') : gdStatus())}</small></span></span></div>${row('gdsync', t('gdNow'))}${row('gdrestore', t('gdRest'))}${row('gdoff', t('gdOff'), 'red')}</div><p class="foot" style="margin:6px 0 0">${esc(t('gdFootOn'))}</p>`
                }
                function gdRefresh() {
                    gdHome();
                    if (!isWA())
                        return;
                    const top = nav.stack.at(-1)?.p;
                    if (top === 'data' || (!nav.stack.length && (nav.tab === 'settings' || nav.tab === 'chats')))
                        render()
                }
                function gdErr(e) {
                    if (e && e.wait) {
                        toast(t('gdWait'));
                        return
                    }
                    if (e && e.scope) {
                        toast(t('gdScope'));
                        return
                    }
                    if (e && e.type === 'popup_failed_to_open') {
                        toast(t('gdPopup'));
                        return
                    }
                    if (e && (e.closed || e.error === 'access_denied' || e.type === 'popup_closed'))
                        return;
                    if (e && e.api) {
                        toast(t('gdApiOff'));
                        return
                    }
                    const code = e && (e.code || e.error || e.type || e.message);
                    if (code && gdState().on)
                        gdSet({
                            err: String(code).slice(0, 40)
                        });
                    toast(t('gdFail') + (code ? ' (' + String(code).slice(0, 40) + ')' : ''))
                }
                async function gdWithToken(fn) {
                    if (GD.busy)
                        return;
                    try {
                        if (!GD.ok())
                            await GD.ask()
                    } catch (e) {
                        gdErr(e);
                        return
                    }
                    GD.busy = true;
                    try {
                        await fn()
                    } catch (e) {
                        if (e && e.auth)
                            GD.drop();
                        gdErr(e)
                    } finally {
                        GD.busy = false;
                        gdRefresh()
                    }
                }
                const gdApply = d => {
                    W = d;
                    norm();
                    nav = {
                        tab: 'chats',
                        stack: [],
                        flt: 'all'
                    };
                    save();
                    if (isWA())
                        render('fade');
                    gdSet({
                        last: Date.now()
                    });
                    toast(t('tRestored'))
                }
                ;
                function gdConnect() {
                    gdWithToken(async () => {
                        await gdMe();
                        const f = await gdFind()
                          , local = W.chats.reduce( (a, c) => a + c.msgs.length, 0)
                          , hi = t('gdHi', (gdState().first || gdState().name || '').trim());
                        gdSet({
                            on: 1
                        });
                        if (!f) {
                            await gdUpload();
                            toast(hi);
                            return
                        }
                        GD.file = f;
                        if (!local) {
                            gdApply(await gdDownload(f));
                            return
                        }
                        toast(hi);
                        actions([[t('gdUseDrive'), () => gdWithToken(async () => gdApply(await gdDownload(f)))], [t('gdUseHere'), () => gdWithToken(async () => {
                            await gdUpload();
                            toast(t('gdSaved'))
                        }
                        )]], t('gdAskT') + ' · ' + gdWhen(Date.parse(f.modifiedTime)))
                    }
                    )
                }
                function gdSyncNow() {
                    gdWithToken(async () => {
                        if (!gdState().email)
                            await gdMe();
                        await gdUpload();
                        toast(t('gdSaved'))
                    }
                    )
                }
                function gdRestoreAsk() {
                    gdWithToken(async () => {
                        const f = await gdFind();
                        if (!f) {
                            toast(t('gdNone'));
                            return
                        }
                        GD.file = f;
                        actions([[t('gdConfirmRest'), () => gdWithToken(async () => gdApply(await gdDownload(f)))]], t('gdAskT') + ' · ' + gdWhen(Date.parse(f.modifiedTime)))
                    }
                    )
                }
                function gdDisconnect() {
                    actions([[t('gdOffYes'), () => {
                        const tok = GD.tok;
                        GD.drop();
                        GD.file = null;
                        try {
                            localStorage.removeItem(GDK)
                        } catch (e) {}
                        if (tok && window.google && google.accounts && google.accounts.oauth2)
                            try {
                                google.accounts.oauth2.revoke(tok, () => {}
                                )
                            } catch (e) {}
                        toast(t('gdOffDone'));
                        gdRefresh()
                    }
                    ]], t('gdOffQ'))
                }
                async function gdPush() {
                    GD.tm = 0;
                    if (GD.busy || !GD.ok())
                        return;
                    GD.busy = true;
                    try {
                        await gdUpload()
                    } catch (e) {
                        gdSet({
                            err: String(e && (e.code || e.message) || 'x').slice(0, 40)
                        });
                        gdRefresh()
                    } finally {
                        GD.busy = false
                    }
                }
                function gdAuto() {
                    if (!gdState().on || !GD.ok())
                        return;
                    clearTimeout(GD.tm);
                    GD.tm = setTimeout(gdPush, 8000)
                }
                /* simpan segera kalau tab ditutup/disembunyikan sebelum jeda 8 detik selesai */
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'hidden' && GD.tm) {
                        clearTimeout(GD.tm);
                        gdPush()
                    }
                }
                );
                /* tombol akun di halaman depan */
                function gdHome() {
                    const b = document.querySelector('[data-gd-home]');
                    if (!b)
                        return;
                    if (!GCID) {
                        b.hidden = true;
                        return
                    }
                    const gs = gdState();
                    b.hidden = false;
                    b.innerHTML = gs.on ? `${gdPic(26)}<span>${esc((gs.first || gs.name || gs.email || '').split(' ')[0] || t('gdT'))}</span>` : `${GLOGO}<span>${esc(t('gdIn'))}</span>`;
                    b.setAttribute('aria-label', gs.on ? t('gdAccOf', gs.email || gs.name || '') : t('gdOn'))
                }
                document.addEventListener('click', e => {
                    const b = e.target.closest('[data-gd-home]');
                    if (!b)
                        return;
                    e.preventDefault();
                    if (!gdState().on) {
                        gdConnect();
                        return
                    }
                    go('whatsapp');
                    setTimeout( () => {
                        nav = {
                            tab: 'settings',
                            stack: [{
                                p: 'data'
                            }],
                            flt: 'all'
                        };
                        render('fade')
                    }
                    , 0)
                }
                );
                proApply();
                if (PRO.s)
                    setTimeout(proRefresh, 900);
                if (TU && PRO.s)
                    setTimeout( () => tuCheck(true), 1500);
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'visible' && TU && PRO.s && TU.st === 'wait')
                        tuCheck(true)
                }
                );
                if (GCID) {
                    gdHome();
                    setTimeout( () => GD.load().catch( () => {}
                    ), 300);
                    if (gdState().on && GD.ok())
                        setTimeout( () => {
                            if (gdDirty())
                                gdAuto()
                        }
                        , 2500)
                }

                /* ---------- reaksi pesan ---------- */
                const RX = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
                function rxTray(m) {
                    const on = (m.react && m.react.e) || [];
                    return `<div class="rx">${RX.map(e => `<button type="button" data-rx="${e}"${on.includes(e) ? ' class="on"' : ''} aria-label="${e}">${e}</button>`).join('')}<button type="button" data-rx="+" class="rxp" aria-label="${esc(t('rxMore'))}">${I.plus}</button></div>`
                }
                function rxToggle(m, e) {
                    const r = m.react && m.react.e ? m.react : {
                        e: [],
                        n: 0
                    };
                    const had = r.e.includes(e);
                    r.e = had ? r.e.filter(x => x !== e) : [...r.e, e].slice(-3);
                    r.n = had ? Math.max(r.e.length, (r.n || 1) - 1) : Math.max(r.e.length, (r.n || 0) + 1);
                    m.react = r.e.length ? r : null;
                    save();
                    renderMsgs(false)
                }
                function rxBind(sh, m) {
                    sh.addEventListener('click', e => {
                        const b = e.target.closest('[data-rx]');
                        if (!b)
                            return;
                        e.stopPropagation();
                        const v = b.dataset.rx;
                        if (v === '+') {
                            closeSheet();
                            setTimeout( () => formSheet({
                                title: t('rxMore'),
                                fields: [{
                                    k: 'e',
                                    l: t('rxEmoji'),
                                    v: '',
                                    ph: '🥺'
                                }],
                                save: x => {
                                    const raw = String(x.e || '').trim();
                                    if (!raw)
                                        return false;
                                    let g = raw;
                                    try {
                                        g = [...new Intl.Segmenter().segment(raw)][0].segment
                                    } catch (_) {
                                        g = [...raw][0]
                                    }
                                    if (!(m.react && m.react.e && m.react.e.includes(g)))
                                        rxToggle(m, g);
                                    return false
                                }
                            }), 80);
                            return
                        }
                        closeSheet();
                        rxToggle(m, v)
                    }
                    , true)
                }
                function paintReacts(ch) {
                    const L = q('.ml');
                    if (!L)
                        return;
                    ch.msgs.forEach(m => {
                        if (m.del || !m.react || !m.react.e || !m.react.e.length)
                            return;
                        const b = L.querySelector(`.b[data-mid="${m.id}"]`);
                        if (!b)
                            return;
                        const n = Math.max(m.react.n || 0, m.react.e.length);
                        const p = document.createElement('span');
                        p.className = 'rxp1';
                        p.innerHTML = `<span class="rxe">${m.react.e.map(esc).join('')}</span>${n > 1 ? `<span class="rxn">${n}</span>` : ''}`;
                        b.classList.add('hrx');
                        b.append(p)
                    }
                    )
                }
                /* ---------- foto/video sekali lihat ---------- */
                function viewOnce(m) {
                    const o = m.once || {}
                      , el = document.createElement('div');
                    el.className = 'v1';
                    el.innerHTML = `<div class="v1-top"><button type="button" class="v1-x" aria-label="${esc(t('close'))}">${I.x || '×'}</button><span>${ONCEI}${esc(t(o.v ? 'onceTV' : 'onceTP'))}</span><i></i></div><div class="v1-md">${okImg(o.img) ? `<img src="${o.img}" alt="">` : ''}${o.v ? `<span class="v1-pl">${I.playS || '▶'}</span>` : ''}</div><p class="v1-n">${esc(t(o.v ? 'onceNoteV' : 'onceNote'))}</p>`;
                    wa.append(el);
                    if (!RM())
                        el.animate([{
                            opacity: 0,
                            transform: 'scale(.96)'
                        }, {
                            opacity: 1,
                            transform: 'none'
                        }], {
                            duration: 260,
                            easing: EASE
                        });
                    el.querySelector('.v1-x').onclick = () => {
                        o.opened = true;
                        m.once = o;
                        save();
                        const fin = () => {
                            el.remove();
                            renderMsgs(false)
                        }
                        ;
                        if (RM())
                            fin();
                        else
                            el.animate([{
                                opacity: 1
                            }, {
                                opacity: 0
                            }], {
                                duration: 200
                            }).onfinish = fin
                    }
                }
                /* ---------- atur foto profil sebelum dipasang (geser + zoom) ---------- */
                function cropPhoto(file) {
                    return new Promise(async res => {
                        let src;
                        try {
                            src = (await readImg(file, 1600)).src
                        } catch (e) {
                            toast(t('tBadPhoto'));
                            return res(null)
                        }
                        document.activeElement && document.activeElement.blur && document.activeElement.blur();
                        const el = document.createElement('div');
                        el.className = 'crp';
                        el.innerHTML = `<div class="crp-st"><img alt="" draggable="false"><i class="crp-m"></i></div><div class="crp-h">${esc(t('cropT'))}<small>${esc(t('cropHint'))}</small></div><div class="crp-z"><span>−</span><input type="range" min="1" max="4" step="0.01" value="1" aria-label="zoom"><span>+</span></div><div class="crp-b"><button type="button" data-x>${esc(t('cancel'))}</button><button type="button" data-ok>${esc(t('choose'))}</button></div>`;
                        wa.append(el);
                        const st = el.querySelector('.crp-st')
                          , img = el.querySelector('img')
                          , mk = el.querySelector('.crp-m')
                          , zr = el.querySelector('input');
                        let iw = 1
                          , ih = 1
                          , D = 300
                          , cx = 0
                          , cy = 0
                          , z = 1
                          , x = 0
                          , y = 0;
                        const P = new Map();
                        let pinch = null;
                        const base = () => D / Math.min(iw, ih);
                        const clamp = () => {
                            const s = base() * z
                              , mx = Math.max(0, (iw * s - D) / 2)
                              , my = Math.max(0, (ih * s - D) / 2);
                            x = Math.max(-mx, Math.min(mx, x));
                            y = Math.max(-my, Math.min(my, y))
                        }
                        ;
                        const draw = () => {
                            clamp();
                            const s = base() * z;
                            img.style.width = iw * s + 'px';
                            img.style.height = ih * s + 'px';
                            img.style.transform = `translate3d(${cx + x - iw * s / 2}px,${cy + y - ih * s / 2}px,0)`;
                            zr.value = z
                        }
                        ;
                        const lay = () => {
                            const r = st.getBoundingClientRect();
                            D = Math.round(Math.min(r.width - 32, r.height - 32, 420));
                            cx = r.width / 2;
                            cy = r.height / 2;
                            mk.style.width = mk.style.height = D + 'px';
                            mk.style.left = cx - D / 2 + 'px';
                            mk.style.top = cy - D / 2 + 'px';
                            draw()
                        }
                        ;
                        img.onload = () => {
                            iw = img.naturalWidth;
                            ih = img.naturalHeight;
                            lay();
                            if (!RM())
                                el.animate([{
                                    opacity: 0
                                }, {
                                    opacity: 1
                                }], {
                                    duration: 220
                                })
                        }
                        ;
                        img.src = src;
                        const ro = new ResizeObserver(lay);
                        ro.observe(st);
                        const zoomTo = (nz, fx=cx, fy=cy) => {
                            nz = Math.max(1, Math.min(4, nz));
                            const k = nz / z;
                            x = (x - (fx - cx)) * k + (fx - cx);
                            y = (y - (fy - cy)) * k + (fy - cy);
                            z = nz;
                            draw()
                        }
                        ;
                        st.addEventListener('pointerdown', e => {
                            st.setPointerCapture(e.pointerId);
                            P.set(e.pointerId, {
                                x: e.clientX,
                                y: e.clientY
                            });
                            if (P.size === 2) {
                                const [a,b] = [...P.values()];
                                pinch = {
                                    d: Math.hypot(a.x - b.x, a.y - b.y),
                                    z
                                }
                            }
                        }
                        );
                        st.addEventListener('pointermove', e => {
                            const o = P.get(e.pointerId);
                            if (!o)
                                return;
                            const n = {
                                x: e.clientX,
                                y: e.clientY
                            };
                            if (P.size === 1) {
                                x += n.x - o.x;
                                y += n.y - o.y;
                                P.set(e.pointerId, n);
                                draw();
                                return
                            }
                            P.set(e.pointerId, n);
                            if (pinch && P.size === 2) {
                                const [a,b] = [...P.values()]
                                  , r = st.getBoundingClientRect();
                                zoomTo(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top)
                            }
                        }
                        );
                        const up = e => {
                            P.delete(e.pointerId);
                            if (P.size < 2)
                                pinch = null
                        }
                        ;
                        st.addEventListener('pointerup', up);
                        st.addEventListener('pointercancel', up);
                        st.addEventListener('wheel', e => {
                            e.preventDefault();
                            const r = st.getBoundingClientRect();
                            zoomTo(z * Math.exp(-e.deltaY * .002), e.clientX - r.left, e.clientY - r.top)
                        }
                        , {
                            passive: false
                        });
                        st.addEventListener('dblclick', e => {
                            const r = st.getBoundingClientRect();
                            zoomTo(z > 1.4 ? 1 : 2, e.clientX - r.left, e.clientY - r.top)
                        }
                        );
                        zr.addEventListener('input', () => zoomTo(+zr.value));
                        const done = v => {
                            ro.disconnect();
                            const fin = () => {
                                el.remove();
                                res(v)
                            }
                            ;
                            if (RM())
                                fin();
                            else
                                el.animate([{
                                    opacity: 1
                                }, {
                                    opacity: 0
                                }], {
                                    duration: 180
                                }).onfinish = fin
                        }
                        ;
                        el.querySelector('[data-x]').onclick = () => done(null);
                        el.querySelector('[data-ok]').onclick = () => {
                            const s = base() * z
                              , sx = (iw * s / 2 - x - D / 2) / s
                              , sy = (ih * s / 2 - y - D / 2) / s
                              , sw = D / s
                              , O = 360
                              , c = document.createElement('canvas');
                            c.width = c.height = O;
                            const g = c.getContext('2d');
                            g.imageSmoothingQuality = 'high';
                            g.drawImage(img, sx, sy, sw, sw, 0, 0, O, O);
                            done(c.toDataURL('image/jpeg', .88))
                        }
                    }
                    )
                }
                /* ---------- layar panggilan (suara/video, pribadi/grup) ---------- */
                const CI = {
                    min: `<svg viewBox="0 0 24 24" ${st2(2)}><path d="M14.5 3.5v6h6M20.5 3.5l-6 6M9.5 20.5v-6h-6M3.5 20.5l6-6"/></svg>`,
                    add: `<svg viewBox="0 0 24 24" ${st2(1.8)}><circle cx="10" cy="8" r="3.6"/><path d="M3.5 19.5c.8-3.4 3.4-5.3 6.5-5.3s5.7 1.9 6.5 5.3M18.5 7.5v6M15.5 10.5h6"/></svg>`,
                    spk: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.5 9.3h3.4L11.6 5v14l-4.7-4.3H3.5z"/><path d="M15 8.7a4.7 4.7 0 0 1 0 6.6M17.8 6a8.6 8.6 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`,
                    micOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M15.2 10.6V6.2a3.2 3.2 0 0 0-6.2-1.1M8.8 9v2a3.2 3.2 0 0 0 5.2 2.5M18.2 11a6.2 6.2 0 0 1-.9 3.2M5.8 11a6.2 6.2 0 0 0 9.6 5.2M12 17.2V21M3.5 3.5l17 17"/></svg>`,
                    vidOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6.2h4.8a3.2 3.2 0 0 1 3.2 3.2v4M16 17.4a3.2 3.2 0 0 1-2.6 .4H5.8a3.2 3.2 0 0 1-3.2-3.2V9.4a3.2 3.2 0 0 1 1.6-2.8M16 10.3l3.9-2.5c.7-.4 1.5.1 1.5.9v6.6c0 .8-.8 1.3-1.5.9L16 13.7M3 3l18 18"/></svg>`,
                    end: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 8.6c-3.6 0-6.9 1-9.2 2.8-.6.5-.9 1.2-.8 2l.3 1.9c.1.8.9 1.3 1.7 1.2l3.1-.5c.7-.1 1.2-.7 1.3-1.4l.2-1.7c1.1-.4 2.2-.6 3.4-.6s2.3.2 3.4.6l.2 1.7c.1.7.6 1.3 1.3 1.4l3.1.5c.8.1 1.6-.4 1.7-1.2l.3-1.9c.1-.8-.2-1.5-.8-2-2.3-1.8-5.6-2.8-9.2-2.8z"/></svg>`,
                    acc: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.6 3.3c.6-.6 1.5-.6 2.1-.1l2 1.8c.6.5.7 1.4.3 2l-1 1.6c-.2.3-.2.8 0 1.1 1 1.7 2.4 3.1 4.1 4.1.3.2.8.2 1.1 0l1.6-1c.7-.4 1.5-.3 2 .3l1.8 2c.5.6.5 1.5-.1 2.1l-1.2 1.2c-1 1-2.5 1.4-3.9.9C9.7 17.7 6.3 14.3 4.6 9.5c-.5-1.4-.1-2.9.9-3.9z"/></svg>`,
                    clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>`,
                    msg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 4C7 4 3.2 7.2 3.2 11.2c0 2.2 1.2 4.2 3 5.5L5.6 20l3.6-1.8c.9.2 1.8.3 2.8.3 5 0 8.8-3.2 8.8-7.3S17 4 12 4z"/></svg>`
                };
                let CALL = null;
                const callChat = () => CALL && W.chats.find(x => x.id === CALL.chId);
                const callPeople = () => CALL ? CALL.ids.map(C).filter(Boolean) : [];
                const vidOf = c => c ? (okImg(c.vid) ? c.vid : (okImg(c.avatar) ? c.avatar : '')) : '';
                const callMulti = () => CALL.grp || callPeople().length > 1;
                const callSecs = () => CALL && CALL.state === 'live' ? Math.max(0, Math.floor((Date.now() - CALL.t0) / 1000) + CALL.base) : 0;
                const clock = n => {
                    const h = Math.floor(n / 3600)
                      , m = Math.floor(n % 3600 / 60)
                      , x = n % 60;
                    return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(x)
                }
                ;
                const durTxt = n => n < 60 ? t('durSec', Math.max(1, n)) : t('durMin', Math.round(n / 60));
                function callSub() {
                    const c = CALL;
                    if (c.state === 'calling')
                        return t('callCalling');
                    if (c.state === 'ringing')
                        return t('callRinging');
                    if (c.state === 'incoming')
                        return c.video ? t('callInVideo') : t('callInVoice');
                    if (c.state === 'ended')
                        return t('callEnded');
                    return clock(callSecs())
                }
                function startCall(video, state) {
                    const ch = cur();
                    if (!ch)
                        return;
                    const ids = ch.group ? (ch.group.members || []).filter(id => C(id)).slice(0, 7) : (C(ch.cid) ? [ch.cid] : []);
                    if (!ids.length) {
                        toast(t('addContactFirst'));
                        return
                    }
                    if (CALL)
                        closeCall(true);
                    document.activeElement && document.activeElement.blur && document.activeElement.blur();
                    const el = document.createElement('div');
                    el.className = 'cs';
                    wa.append(el);
                    CALL = {
                        chId: ch.id,
                        grp: !!ch.group,
                        video: !!video,
                        ids,
                        state: state || 'calling',
                        dir: state === 'incoming' ? 'in' : 'out',
                        base: 0,
                        t0: 0,
                        muted: false,
                        spk: false,
                        camOff: false,
                        mutedIds: [],
                        stream: null,
                        el,
                        tm: 0,
                        iv: 0
                    };
                    bindCall(el);
                    paintCall();
                    if (!RM())
                        el.animate([{
                            transform: 'translateY(100%)'
                        }, {
                            transform: 'none'
                        }], {
                            duration: 420,
                            easing: EASE
                        });
                    if (CALL.state === 'calling')
                        CALL.tm = setTimeout( () => {
                            if (CALL && CALL.state === 'calling') {
                                CALL.state = 'ringing';
                                paintCall()
                            }
                        }
                        , 1600);
                    CALL.iv = setInterval( () => {
                        if (!CALL)
                            return;
                        const s = CALL.el.querySelector('.cs-sub');
                        if (s && CALL.state === 'live')
                            s.textContent = callSub();
                        const p = wa.querySelector('.cs-pill b');
                        if (p)
                            p.textContent = CALL.state === 'live' ? clock(callSecs()) : callSub()
                    }
                    , 500)
                }
                function selfMedia(sz) {
                    const c = CALL;
                    if (c.camOff || !c.video)
                        return `<div class="cs-off">${av(W.me.avatar, sz)}</div>`;
                    if (c.stream)
                        return '<video data-self autoplay muted playsinline></video>';
                    return okImg(W.me.vid) ? `<img class="full" src="${W.me.vid}" alt="">` : `<div class="cs-off">${av(W.me.avatar, sz)}</div>`
                }
                function paintCall() {
                    const c = CALL;
                    if (!c)
                        return;
                    const ch = callChat()
                      , P = callPeople();
                    if (!ch || !P.length) {
                        closeCall(true);
                        return
                    }
                    const multi = callMulti()
                      , st = c.state
                      , live = st === 'live'
                      , inc = st === 'incoming'
                      , one = P[0];
                    const title = c.grp ? ch.group.name : P.map(x => x.name || '~').join(', ');
                    const bgAv = c.grp ? ch.group.avatar : one.avatar;
                    let bg = ''
                      , mid = ''
                      , pip = ''
                      , vidFull = false;
                    if (!multi && c.video && live && !inc) {
                        const im = vidOf(one);
                        if (im) {
                            bg = `<img class="full" src="${im}" alt="">`;
                            vidFull = true
                        } else
                            mid = `<div class="cs-mid">${av(one.avatar, 128)}</div>`;
                        pip = `<div class="cs-pip">${selfMedia(44)}</div>`
                    } else if (!multi && c.video && !inc && !c.camOff && (c.stream || okImg(W.me.vid))) {
                        bg = c.stream ? '<video data-self autoplay muted playsinline></video>' : `<img class="full" src="${W.me.vid}" alt="">`;
                        vidFull = true;
                        mid = `<div class="cs-mid">${av(one.avatar, 112)}</div>`
                    } else if (multi && !inc) {
                        const n = P.length + 1
                          , sz = n <= 2 ? 96 : n <= 4 ? 72 : 56;
                        const tile = (x, me) => {
                            const muted = me ? c.muted : c.mutedIds.includes(x.id)
                              , name = me ? t('you') : (x.name || '~')
                              , im = me ? '' : vidOf(x);
                            const media = me ? (c.video && !c.camOff && (c.stream || okImg(W.me.vid)) ? selfMedia(sz) : av(W.me.avatar, sz)) : (c.video && live && im ? `<img class="full" src="${im}" alt="">` : av(x.avatar, sz));
                            return `<div class="cs-tile">${media}<span class="cs-tn">${muted ? CI.micOff : ''}<span>${esc(name)}</span></span>${!me && !live ? `<span class="cs-ring">${esc(callSub())}</span>` : ''}</div>`
                        }
                        ;
                        mid = `<div class="cs-grid n${Math.min(n, 8)}">${tile(null, true)}${P.map(x => tile(x, false)).join('')}</div>`
                    } else
                        mid = `<div class="cs-mid">${av(bgAv, c.grp ? 128 : 128, c.grp)}</div>`;
                    if (!bg && okImg(bgAv))
                        bg = `<img class="blur" src="${bgAv}" alt="">`;
                    const bar = inc ? `<div class="cs-in"><div class="cs-q"><button data-cremind>${CI.clock}<span>${esc(t('callRemind'))}</span></button><button data-cmsg>${CI.msg}<span>${esc(t('callMsg'))}</span></button></div><div class="cs-ans"><button data-cdecl><i class="r">${CI.end}</i><span>${esc(t('callDecline'))}</span></button><button data-cacc><i class="ok">${c.video ? I.video : CI.acc}</i><span>${esc(t('callAccept'))}</span></button></div></div>` : `<div class="cs-bar"><button data-cmore aria-label="more">${I.more}</button><button data-cvid class="${c.video && !c.camOff ? 'on' : ''}" aria-label="video">${c.video && !c.camOff ? I.video : CI.vidOff}</button><button data-cspk class="${c.spk ? 'on' : ''}" aria-label="speaker">${CI.spk}</button><button data-cmute class="${c.muted ? 'on' : ''}" aria-label="mute">${c.muted ? CI.micOff : I.mic}</button><button class="end" data-cend aria-label="end">${CI.end}</button></div>`;
                    c.el.className = 'cs' + (vidFull ? ' vid' : '') + (multi && !inc ? ' multi' : '') + (live ? ' live' : '') + (st === 'ended' ? ' ended' : '');
                    c.el.innerHTML = `<div class="cs-bg">${bg}</div><div class="cs-top"><button class="cs-ic" data-cmin aria-label="minimize">${CI.min}</button><span class="cs-lock">${I.lock}${esc(t('callE2e'))}</span><button class="cs-ic" data-cadd aria-label="add">${CI.add}</button></div><div class="cs-hd"><b class="cs-nm">${esc(title)}</b><span class="cs-sub">${esc(callSub())}</span></div>${mid || '<div class="cs-mid"></div>'}${pip}${bar}`;
                    if (c.stream)
                        c.el.querySelectorAll('video[data-self]').forEach(v => {
                            v.srcObject = c.stream;
                            v.play && v.play().catch( () => {}
                            )
                        }
                        )
                }
                function setCallState(s) {
                    const c = CALL;
                    if (!c)
                        return;
                    clearTimeout(c.tm);
                    if (s === 'live') {
                        if (c.state !== 'live') {
                            c.t0 = Date.now()
                        }
                    }
                    if (s === 'incoming')
                        c.dir = 'in';
                    else if (c.state === 'incoming' && s !== 'live')
                        c.dir = 'out';
                    c.state = s;
                    paintCall()
                }
                function bindCall(el) {
                    el.addEventListener('click', e => {
                        const c = CALL;
                        if (!c || c.state === 'ended')
                            return;
                        const b = e.target.closest('button');
                        if (!b)
                            return;
                        const d = b.dataset;
                        if ('cmin' in d)
                            return minCall();
                        if ('cend' in d || 'cdecl' in d)
                            return endCall();
                        if ('cremind' in d) {
                            endCall();
                            return
                        }
                        if ('cmsg' in d) {
                            endCall();
                            setTimeout( () => {
                                const tx = q('textarea');
                                tx && tx.focus()
                            }
                            , 1000);
                            return
                        }
                        if ('cacc' in d)
                            return setCallState('live');
                        if ('cmute' in d) {
                            c.muted = !c.muted;
                            return paintCall()
                        }
                        if ('cspk' in d) {
                            c.spk = !c.spk;
                            return paintCall()
                        }
                        if ('cvid' in d) {
                            if (!c.video) {
                                c.video = true;
                                c.camOff = false
                            } else
                                c.camOff = !c.camOff;
                            return paintCall()
                        }
                        if ('cadd' in d)
                            return addToCall();
                        if ('cmore' in d)
                            return callMore()
                    }
                    )
                }
                function addToCall() {
                    const c = CALL
                      , ch = callChat();
                    const pool = (c.grp ? (ch.group.members || []) : sorted().map(x => x.id)).filter(id => C(id) && !c.ids.includes(id));
                    if (!pool.length) {
                        toast(t('cAllIn'));
                        return
                    }
                    actions(pool.slice(0, 30).map(id => [C(id).name || '~', () => {
                        c.ids.push(id);
                        paintCall()
                    }
                    ]), t('cAddWho'))
                }
                function callMore() {
                    const c = CALL;
                    if (!c)
                        return;
                    const multi = callMulti()
                      , P = callPeople()
                      , items = [];
                    items.push([t('cState'), () => actions([[t('callCalling'), () => setCallState('calling')], [t('callRinging'), () => setCallState('ringing')], [t('cLive'), () => setCallState('live')], [t('cIncoming'), () => setCallState('incoming')]], t('cState'))]);
                    if (c.state === 'live')
                        items.push([t('cDur'), () => formSheet({
                            title: t('cDur'),
                            fields: [{
                                k: 'd',
                                l: t('cDurL'),
                                v: clock(callSecs())
                            }],
                            save: v => {
                                const p = String(v.d || '').trim().split(/[:.]/).map(x => parseInt(x) || 0);
                                const n = p.length >= 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 60;
                                if (CALL) {
                                    CALL.base = Math.max(0, n);
                                    CALL.t0 = Date.now();
                                    paintCall()
                                }
                                return false
                            }
                        })]);
                    items.push([c.video ? t('cToVoice') : t('cToVideo'), () => {
                        c.video = !c.video;
                        c.camOff = false;
                        if (!c.video)
                            stopCam();
                        paintCall()
                    }
                    ]);
                    if (c.video) {
                        const PR = '';
                        items.push([t('cVidPhoto') + PR, proGate( () => {
                            const pick = x => pickFile(async f => {
                                try {
                                    const r = await readImg(f, 1280);
                                    x.vid = r.src;
                                    save();
                                    paintCall()
                                } catch (e) {
                                    toast(t('tBadPhoto'))
                                }
                            }
                            );
                            P.length === 1 ? pick(P[0]) : actions(P.map(x => [x.name || '~', () => pick(x)]), t('cPickWho'))
                        }
                        )]);
                        items.push([t('cMyPhoto') + PR, proGate( () => pickFile(async f => {
                            try {
                                const r = await readImg(f, 1280);
                                W.me.vid = r.src;
                                save();
                                paintCall()
                            } catch (e) {
                                toast(t('tBadPhoto'))
                            }
                        }
                        ))]);
                        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
                            items.push([c.stream ? t('cRealCamOff') : t('cRealCam'), () => {
                                if (c.stream) {
                                    stopCam();
                                    paintCall();
                                    return
                                }
                                navigator.mediaDevices.getUserMedia({
                                    video: {
                                        facingMode: 'user'
                                    },
                                    audio: false
                                }).then(s => {
                                    if (!CALL) {
                                        s.getTracks().forEach(x => x.stop());
                                        return
                                    }
                                    CALL.stream = s;
                                    CALL.camOff = false;
                                    paintCall()
                                }
                                ).catch( () => toast(t('cNoCam')))
                            }
                            ])
                    }
                    if (multi)
                        items.push([t('cMuteP'), () => formSheet({
                            title: t('cMuteP'),
                            fields: [{
                                k: 'm',
                                l: t('cPeople'),
                                t: 'multi',
                                o: P.map(x => [x.id, x.name || '~']),
                                v: c.mutedIds.slice()
                            }],
                            save: v => {
                                if (CALL) {
                                    CALL.mutedIds = v.m || [];
                                    paintCall()
                                }
                                return false
                            }
                        })]);
                    if (c.grp) {
                        const ch = callChat()
                          , mem = (ch.group.members || []).filter(id => C(id));
                        items.push([t('cPeople'), () => formSheet({
                            title: t('cPeople'),
                            fields: [{
                                k: 'p',
                                l: t('cPeople'),
                                t: 'multi',
                                o: mem.map(id => [id, C(id).name || '~']),
                                v: c.ids.slice()
                            }],
                            save: v => {
                                if (CALL && v.p && v.p.length) {
                                    CALL.ids = v.p;
                                    paintCall()
                                }
                                return false
                            }
                        })])
                    }
                    items.push([W.prefs.callLog === false ? t('cLogOff') : t('cLogOn'), () => {
                        W.prefs.callLog = W.prefs.callLog === false;
                        save();
                        toast(W.prefs.callLog ? t('cLogOn') : t('cLogOff'))
                    }
                    ]);
                    actions(items)
                }
                function stopCam() {
                    if (CALL && CALL.stream) {
                        CALL.stream.getTracks().forEach(x => x.stop());
                        CALL.stream = null
                    }
                }
                function minCall() {
                    const c = CALL;
                    if (!c)
                        return;
                    c.el.hidden = true;
                    let p = wa.querySelector('.cs-pill');
                    if (!p) {
                        p = document.createElement('button');
                        p.type = 'button';
                        p.className = 'cs-pill';
                        wa.append(p);
                        p.onclick = () => {
                            if (!CALL)
                                return p.remove();
                            CALL.el.hidden = false;
                            p.remove();
                            paintCall()
                        }
                    }
                    p.innerHTML = `${c.video ? I.video : CI.acc}<b>${esc(c.state === 'live' ? clock(callSecs()) : callSub())}</b><span>${esc(t('cBack'))}</span>`
                }
                function endCall() {
                    const c = CALL;
                    if (!c || c.state === 'ended')
                        return;
                    clearTimeout(c.tm);
                    const live = c.state === 'live'
                      , sec = callSecs()
                      , ch = callChat();
                    if (W.prefs.callLog !== false && ch) {
                        const missed = c.dir === 'in' && !live;
                        ch.msgs.push({
                            id: uid(),
                            side: c.dir === 'in' ? 'in' : 'out',
                            from: c.dir === 'in' && ch.group ? c.ids[0] : null,
                            kind: 'call',
                            call: {
                                video: c.video,
                                missed,
                                dur: live ? durTxt(sec) : ''
                            },
                            text: '',
                            time: nowStr(),
                            st: W.prefs.blue ? 'read' : 'recv'
                        });
                        const i = W.chats.indexOf(ch);
                        if (i > 0) {
                            W.chats.splice(i, 1);
                            W.chats.unshift(ch)
                        }
                        ch.when = '';
                        if (!c.grp && c.ids.length === 1)
                            W.calls.unshift({
                                id: uid(),
                                cid: c.ids[0],
                                dir: missed ? 'missed' : c.dir,
                                video: c.video,
                                when: nowStr()
                            });
                        save()
                    }
                    c.state = 'ended';
                    c.el.hidden = false;
                    wa.querySelector('.cs-pill')?.remove();
                    paintCall();
                    setTimeout( () => closeCall(false), 1100)
                }
                function closeCall(now) {
                    const c = CALL;
                    if (!c)
                        return;
                    CALL = null;
                    clearTimeout(c.tm);
                    clearInterval(c.iv);
                    if (c.stream)
                        c.stream.getTracks().forEach(x => x.stop());
                    wa.querySelector('.cs-pill')?.remove();
                    const done = () => {
                        c.el.remove();
                        render()
                    }
                    ;
                    if (now || RM())
                        done();
                    else
                        c.el.animate([{
                            opacity: 1,
                            transform: 'none'
                        }, {
                            opacity: 0,
                            transform: 'translateY(40px)'
                        }], {
                            duration: 320,
                            easing: EASE
                        }).onfinish = done
                }

                /* ---------- event ---------- */
                wa.addEventListener('click', e => {
                    if (e.target.closest('.shw,.lock,.bnr,.stc,.stv'))
                        return;
                    if (Date.now() - rowSwAt < 350 && !e.target.closest('.swa'))
                        return;
                    if (openRow && !e.target.closest('.swa')) {
                        closeRow();
                        return
                    }
                    const at = e.target.closest('[data-att]');
                    if (at)
                        return attAct(at.dataset.att);
                    const sk = e.target.closest('[data-stk]');
                    if (sk) {
                        const i = +sk.dataset.stk;
                        if (q('.sgrid')?.classList.contains('man')) {
                            W.stickers.splice(i, 1);
                            save();
                            panel = null;
                            openPanel('stk');
                            q('.sgrid').classList.add('man');
                            return
                        }
                        pushMsg({
                            kind: 'sticker',
                            img: W.stickers[i]
                        });
                        return
                    }
                    if (e.target.closest('[data-man]')) {
                        q('.sgrid').classList.toggle('man');
                        return
                    }
                    const fl = e.target.closest('[data-flt]');
                    if (fl) {
                        nav.flt = fl.dataset.flt;
                        render('fade');
                        return
                    }
                    const tg = e.target.closest('[data-act],[data-tab]');
                    if (!tg)
                        return;
                    if (tg.dataset.tab) {
                        const same = nav.tab === tg.dataset.tab && !nav.stack.length;
                        nav.tab = tg.dataset.tab;
                        nav.stack = [];
                        if (!same)
                            render('fade');
                        return
                    }
                    const a = tg.dataset.act
                      , id = tg.dataset.id;
                    if (a === 'open') {
                        nav.stack = [{
                            p: 'room',
                            id
                        }];
                        sender = 'out';
                        render('push')
                    } else if (a === 'back') {
                        nav.stack.pop();
                        if (!nav.stack.some(x => x.p === 'bg'))
                            bgEdit = null;
                        render('pop')
                    } else if (a === 'compose')
                        compose();
                    else if (a === 'newcontact')
                        contactSheet();
                    else if (a === 'more')
                        actions([[t('newChat'), compose], [t('newGroup'), newGroup], [t('newContact'), () => contactSheet()], [t('markRead'), () => {
                            W.chats.forEach(c => c.unread = 0);
                            save();
                            render()
                        }
                        ]]);
                    else if (a === 'mystatus' || a === 'profile')
                        profileSheet();
                    else if (a === 'pinchat') {
                        const c = W.chats.find(x => x.id === id);
                        if (c) {
                            c.pin = !c.pin;
                            openRow = null;
                            save();
                            render()
                        }
                    } else if (a === 'delchat')
                        delChat(id);
                    else if (a === 'mystory')
                        myStoryMenu();
                    else if (a === 'stcontact') {
                        const c = C(id);
                        if (c)
                            actions([[t('addPhotoSt'), () => storyPhoto(c.id)], [t('addTextSt'), () => storyText(c.id)], [t('editContact'), () => contactSheet(c)]], c.name)
                    } else if (a === 'rpx') {
                        replyTo = null;
                        paintReply()
                    } else if (a === 'newstory') {
                        tg.dataset.k === 'img' ? storyPhoto('me') : storyText('me')
                    } else if (a === 'viewstory')
                        viewStory(id);
                    else if (a === 'mic')
                        startRec();
                    else if (a === 'reccancel')
                        stopRec(false);
                    else if (a === 'recsend')
                        stopRec(true);
                    else if (a === 'contact')
                        contactSheet(C(id));
                    else if (a === 'call')
                        callSheet(W.calls.find(x => x.id === id));
                    else if (a === 'newcall')
                        callSheet();
                    else if (a === 'sub') {
                        nav.stack.push({
                            p: tg.dataset.p
                        });
                        render('push')
                    } else if (a === 'decor')
                        toast(t('decor'));
                    else if (a === 'vcall')
                        startCall(true);
                    else if (a === 'callmenu')
                        actions([[t('voiceCall'), () => startCall(false)], [t('videoCall'), () => startCall(true)]]);
                    else if (a === 'acall')
                        startCall(false);
                    else if (a === 'lang') {
                        W.lang = tg.dataset.v;
                        save();
                        render()
                    } else if (a === 'theme') {
                        W.theme = tg.dataset.v;
                        save();
                        render()
                    } else if (a === 'bg') {
                        const v = {
                            t: tg.dataset.t,
                            c: tg.dataset.c
                        };
                        if ((bgEdit || curMode()) === 'dark')
                            W.bgD = v;
                        else
                            W.bg = v;
                        save();
                        render()
                    } else if (a === 'bgmode') {
                        bgEdit = tg.dataset.v;
                        render()
                    } else if (a === 'bubble') {
                        W.prefs.bubble = tg.dataset.c;
                        save();
                        render()
                    } else if (a === 'wp') {
                        W.lock.wp = tg.dataset.v;
                        save();
                        render()
                    } else if (a === 'lock')
                        openLock();
                    else if (a === 'lnotif')
                        lockNotifSheet(W.lock.notifs.find(x => x.id === id));
                    else if (a === 'sendnotif')
                        sendNotif();
                    else if (a === 'chatinfo')
                        chatInfo();
                    else if (a === 'attach')
                        openPanel('att');
                    else if (a === 'stickers')
                        openPanel('stk');
                    else if (a === 'camera')
                        pickPhoto(true);
                    else if (a === 'prologin') {
                        proLogin(curPage.querySelector('[data-proid]')?.value, curPage.querySelector('[data-propw]')?.value)
                    } else if (a === 'probuy') {
                        const m = +tg.dataset.m
                          , pk = PACKS.find(x => x.m === m);
                        if (pk)
                            actions([[t('proPay', pk.c), () => proBuy(m)]], t('proConfirm', t('proPack', m)))
                    } else if (a === 'protopup')
                        window.open(PG_URL, '_blank', 'noopener');
                    else if (a === 'tubuy') {
                        const c = +tg.dataset.c
                          , k = COIN_PACKS.find(x => x.coins === c);
                        if (k) {
                            if (TU && TU.st === 'wait' && Date.now() < TU.exp && !TU.claimed)
                                actions([[t('tuReplace'), () => tuCreate(c)]], t('tuHasBill'));
                            else
                                tuCreate(c)
                        }
                    } else if (a === 'tuclaim')
                        tuClaim();
                    else if (a === 'tucheck')
                        tuCheck();
                    else if (a === 'tuproof')
                        tuProof();
                    else if (a === 'tusaveqr')
                        tuSaveQR();
                    else if (a === 'tucopy') {
                        if (TU)
                            navigator.clipboard?.writeText(String(Math.round(TU.amount))).then( () => toast(t('tuCopied')), () => {}
                            )
                    } else if (a === 'tuagain') {
                        TU = null;
                        tuSave();
                        nav.stack = [...nav.stack.filter(x => x.p !== 'probill' && x.p !== 'protopup'), {
                            p: 'protopup'
                        }];
                        render()
                    } else if (a === 'prologout')
                        actions([[t('proOut'), () => proLogout()]], t('proOutQ'));
                    else if (a === 'godown') {
                        const ms = q('.msgs');
                        ms.scrollTo({
                            top: endTop(ms),
                            behavior: RM() ? 'auto' : 'smooth'
                        })
                    } else if (a === 'backup')
                        backup();
                    else if (a === 'gdon')
                        gdConnect();
                    else if (a === 'gdsync')
                        gdSyncNow();
                    else if (a === 'gdrestore')
                        gdRestoreAsk();
                    else if (a === 'gdoff')
                        gdDisconnect();
                    else if (a === 'bksnooze') {
                        W.bkSnooze = Date.now() + 7 * 864e5;
                        save();
                        render()
                    } else if (a === 'reset') {
                        if (!tg.dataset.arm) {
                            tg.dataset.arm = 1;
                            tg.querySelector('.nm').textContent = t('resetConfirm');
                            return
                        }
                        W = sample();
                        norm();
                        nav = {
                            tab: 'chats',
                            stack: [],
                            flt: 'all'
                        };
                        save();
                        render('fade');
                        toast(t('tReset'))
                    }
                }
                );
                function field(el) {
                    if (el.dataset.lk !== undefined) {
                        const k = el.dataset.lk;
                        W.lock[k] = el.type === 'checkbox' ? el.checked : el.value;
                        save();
                        return true
                    }
                    if (el.dataset.nf !== undefined) {
                        const k = el.dataset.nf;
                        let v = el.type === 'checkbox' ? el.checked : el.value;
                        if (k === 'delay')
                            v = +v;
                        if (k === 'hold')
                            v = v === '1';
                        W.notif[k] = v;
                        save();
                        if (k === 'kind')
                            curPage?.querySelectorAll('[data-nmsg]').forEach(x => x.hidden = v !== 'msg');
                        return true
                    }
                    return false
                }
                wa.addEventListener('input', e => {
                    const el = e.target;
                    if (el.closest('.shw'))
                        return;
                    if (el.hasAttribute('data-fs')) {
                        W.prefs.fs = +el.value;
                        wa.style.setProperty('--fs', el.value + 'px');
                        const v = curPage.querySelector('[data-fsv]');
                        if (v)
                            v.textContent = el.value + ' pt · ' + t('fsHint');
                        save();
                        return
                    }
                    field(el)
                }
                );
                wa.addEventListener('change', async e => {
                    const el = e.target;
                    if (el.closest('.shw'))
                        return;
                    if (field(el))
                        return;
                    if (el.dataset.prefsel) {
                        if (el.dataset.prefsel === 'frame' && el.value !== 'full' && !isPro()) {
                            el.value = 'full';
                            proAsk();
                            return
                        }
                        W.prefs[el.dataset.prefsel] = el.value;
                        save();
                        if (el.dataset.prefsel === 'shape')
                            theme()
                    } else if (el.dataset.pref) {
                        W.prefs[el.dataset.pref] = el.checked;
                        save()
                    } else if (el.hasAttribute('data-auto')) {
                        W.theme = el.checked ? 'auto' : 'light';
                        save();
                        render()
                    } else if (el.hasAttribute('data-restore')) {
                        if (el.files[0])
                            restore(el.files[0]);
                        el.value = ''
                    } else if (el.hasAttribute('data-newstk')) {
                        const fl = el.files[0];
                        el.value = '';
                        if (!fl)
                            return;
                        try {
                            W.stickers.unshift((await readImg(fl, 300, true)).src);
                            save();
                            panel = null;
                            openPanel('stk')
                        } catch (err) {
                            toast(t('tBadImg'))
                        }
                    } else if (el.hasAttribute('data-bgimg')) {
                        const fl = el.files[0];
                        el.value = '';
                        if (!fl)
                            return;
                        try {
                            const src = (await readImg(fl, 1200)).src;
                            if ((bgEdit || curMode()) === 'dark') {
                                W.bgImgD = src;
                                W.bgD = {
                                    t: 'img'
                                }
                            } else {
                                W.bgImg = src;
                                W.bg = {
                                    t: 'img'
                                }
                            }
                            save();
                            render()
                        } catch (err) {
                            toast(t('tBadPhoto'))
                        }
                    } else if (el.hasAttribute('data-wpimg')) {
                        const fl = el.files[0];
                        el.value = '';
                        if (!fl)
                            return;
                        try {
                            W.lock.wpImg = (await readImg(fl, 1200)).src;
                            W.lock.wp = 'img';
                            save();
                            render()
                        } catch (err) {
                            toast(t('tBadPhoto'))
                        }
                    } else if (el.hasAttribute('data-meav')) {
                        const fl = el.files[0];
                        el.value = '';
                        if (!fl)
                            return;
                        const c = await cropPhoto(fl);
                        if (!c)
                            return;
                        W.me.avatar = c;
                        save();
                        render()
                    }
                }
                );
                const vwrap = $('#v-wa');
                try {
                    localStorage.removeItem('pageitna.kbh')
                } catch (e) {}
                let fullH = 0;
                function fitVV() {
                    if (!isWA()) {
                        vwrap.style.transform = '';
                        return
                    }
                    const vv = window.visualViewport
                      , h = vv ? vv.height : innerHeight
                      , top = vv ? Math.max(0, vv.offsetTop) : 0;
                    const typing = document.activeElement && document.activeElement.matches && document.activeElement.matches('textarea,input,[contenteditable]');
                    fullH = typing ? Math.max(fullH, h) : (!fullH || h >= fullH - 120 ? h : fullH);
                    wa.style.setProperty('--fullh', Math.round(fullH) + 'px');
                    wa.style.height = Math.round(h) + 'px';
                    vwrap.style.transform = top ? `translate3d(0,${Math.round(top)}px,0)` : '';
                    const ms = q('.msgs');
                    if (ms && !isFrm() && document.activeElement === q('textarea'))
                        ms.scrollTop = endTop(ms);
                    paintFrame()
                }

                /* ---------- rasio layar chat 1:1 / 4:5: layar tetap penuh, kolom ketik naik sampai tinggi = lebar x rasio ---------- */
                function paintFrame() {
                    if (!R || !R.classList.contains('room'))
                        return;
                    const f = isPro() ? W.prefs.frame : 'full'
                      , on = f === '1:1' || f === '4:5'
                      , was = R.classList.contains('frm');
                    R.classList.toggle('frm', on);
                    if (!on) {
                        if (was) {
                            R.style.removeProperty('--fh');
                            requestAnimationFrame( () => R && R._pads && R._pads())
                        }
                        return
                    }
                    const v = Math.round(wa.clientWidth * (f === '1:1' ? 1 : 1.25)) + 'px';
                    if (R.style.getPropertyValue('--fh') !== v || !was) {
                        R.style.setProperty('--fh', v);
                        requestAnimationFrame( () => R && R._pads && R._pads())
                    }
                }
                addEventListener('resize', () => paintFrame());
                let settleT = 0;
                function settle() {
                    cancelAnimationFrame(settleT);
                    const t0 = performance.now();
                    const f = () => {
                        fitVV();
                        if (performance.now() - t0 < 800)
                            settleT = requestAnimationFrame(f)
                    }
                    ;
                    f()
                }
                if (window.visualViewport) {
                    visualViewport.addEventListener('resize', fitVV);
                    visualViewport.addEventListener('scroll', fitVV)
                }
                document.addEventListener('focusin', () => {
                    if (isWA())
                        settle()
                }
                );
                document.addEventListener('focusout', () => {
                    if (isWA())
                        settle()
                }
                );

                function route() {
                    setTimeout( () => {
                        paintChrome();
                        fitVV()
                    }
                    , 0);
                    if (!isWA())
                        wa.style.height = '';
                    if (!FILE && location.hash === '#whatsapp') {
                        history.replaceState(null, '', location.pathname.replace(/\/(index\.html)?$/, '') + '/whatsapp')
                    }
                    const on = isWA();
                    $('#v-home').hidden = on;
                    $('#v-wa').hidden = !on;
                    if (on) {
                        nav = {
                            tab: 'chats',
                            stack: [],
                            flt: 'all'
                        };
                        curPage && curPage.remove();
                        curPage = null;
                        render('fade')
                    }
                    scrollTo(0, 0)
                }
                addEventListener('hashchange', route);
                addEventListener('popstate', route);
                route();
            }

            /* peringatan browser bawaan aplikasi */
            (function() {
                const ua = navigator.userAgent
                  , m = ua.match(/Instagram|FBAN|FBAV|FB_IAB|Threads|Barcelona|TikTok|musical_ly|BytedanceWebview|Line\/|Twitter|LinkedInApp|Snapchat/i);
                if (!m)
                    return;
                try {
                    if (sessionStorage.getItem('pageitna.iab'))
                        return
                } catch (e) {}
                const app = /Instagram/i.test(m[0]) ? 'Instagram' : /Threads|Barcelona/i.test(m[0]) ? 'Threads' : /TikTok|musical|Bytedance/i.test(m[0]) ? 'TikTok' : /FB/i.test(m[0]) ? 'Facebook' : /Line/i.test(m[0]) ? 'LINE' : /Twitter/i.test(m[0]) ? 'X' : /LinkedIn/i.test(m[0]) ? 'LinkedIn' : 'Snapchat';
                const ios = /iPhone|iPad|iPod/.test(ua)
                  , br = ios ? 'Safari' : 'Chrome';
                const el = document.createElement('div');
                el.className = 'iab';
                el.setAttribute('role', 'dialog');
                el.innerHTML = `<div class="iab-c"><b>Buka di ${br} biar chat nggak hilang</b><p>Kamu lagi buka lewat browser bawaan ${app}. Chat yang kamu bikin di sini bisa hilang begitu ${app} ditutup. Ketuk ⋯ di pojok, lalu pilih <i>Buka di browser</i>.</p><div class="iab-b"><button type="button" data-copy>Salin link</button><button type="button" data-ok>Oke</button></div></div>`;
                const css = document.createElement('style');
                css.textContent = `.iab{position:fixed;inset:auto 0 0;z-index:2147483000;padding:0 12px calc(env(safe-area-inset-bottom) + 12px);display:flex;justify-content:center;animation:iabIn .4s cubic-bezier(.32,.72,0,1)}@keyframes iabIn{from{transform:translateY(110%)}}.iab-c{max-width:420px;width:100%;box-sizing:border-box;background:#1c1b21;color:#fff;border-radius:20px;padding:16px 16px 12px;box-shadow:0 12px 40px rgba(0,0,0,.3);font:14px/1.45 -apple-system,BlinkMacSystemFont,"Plus Jakarta Sans",system-ui,sans-serif}.iab-c b{display:block;font-size:15px;margin-bottom:4px}.iab-c p{margin:0 0 12px;color:rgba(255,255,255,.75);font-size:13px}.iab-b{display:flex;gap:8px;justify-content:flex-end}.iab-b button{border:0;min-height:0;border-radius:999px;padding:8px 16px;font:600 13.5px/1.2 inherit;background:rgba(255,255,255,.14);color:#fff}.iab-b [data-ok]{background:#fff;color:#1c1b21}`;
                document.head.append(css);
                document.body.append(el);
                el.querySelector('[data-ok]').onclick = () => {
                    el.remove();
                    try {
                        sessionStorage.setItem('pageitna.iab', '1')
                    } catch (e) {}
                }
                ;
                el.querySelector('[data-copy]').onclick = async e => {
                    const b = e.currentTarget
                      , u = location.origin + location.pathname;
                    try {
                        await navigator.clipboard.writeText(u);
                        b.textContent = 'Tersalin ✓'
                    } catch (_) {
                        prompt('Salin link ini:', u)
                    }
                }
                ;
            }
            )();
        