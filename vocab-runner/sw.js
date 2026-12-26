// Service Worker: hält die App für den Offline-Betrieb bereit (wird beim Bauen mit der Dateiliste befüllt).
// Seiten: erst Netz (damit Updates sofort ankommen), sonst gespeicherte Fassung. Dateien: erst Speicher.
// Spielfiguren (bis auf die erste) kommen erst dazu, wenn sie zu sehen waren – sonst lüde jeder erste Besuch drei
// Megabyte, die vielleicht nie gebraucht werden. Ebenso PDF.js und die Aufnahmen der eingebauten Stimme.
// Die Texterkennung (ocr/…) verwaltet ihre Modelle selbst und wird hier nicht angefasst.
const VERSION = '7.2.0-my47ymrp';
const FILES = ["./","manifest.webmanifest","icons/icon-192.png","icons/icon-512.png","icons/apple-touch-icon.png","icons/icon.svg","assets/index-DMNG_E_t.js","assets/Fehler-CyPn1XqH.js","assets/Muendlich-QXrkZ0WZ.js","assets/Pruefung-Dx2Wi-N9.js","assets/Quiz-BnojSEIH.js","assets/Reise-D3lfyKLe.js","assets/Reisepass-DQ90stq8.js","assets/Selbst-DmvzksR7.js","assets/Wissensstadt-BRVTC_QU.js","assets/bild-ChmW3cd8.js","assets/bio-Chz9XjYT.js","assets/chemie-BZLq92_Z.js","assets/classPrivateFieldGet2-BUdqVQnf.js","assets/engine-DnWwsayx.js","assets/geo-Ds1OfPHP.js","assets/laender-DAzdLq5T.js","assets/lernseiten-DFHA1J3w.js","assets/mathe-l-Vo-IOG.js","assets/parts-CkDA7UVV.js","assets/src-BC2YCm5j.js","assets/vorrat-CiU8ZFLx.js","assets/zettel-00r2T1kZ.js","assets/Reise-DqkE_UL0.css","assets/Reisepass-Cw90kaGc.css","assets/Wissensstadt-w5crnPX3.css","assets/abend-B_vhK9dO.webp","assets/asphalt.c-JBtp-kA7.webp","assets/asphalt.h-DXmMqyUJ.webp","assets/bahnsteig.c-BaByBMdR.webp","assets/bau.worker-CZS4dhvY.js","assets/ben-C4Yqj8BZ.webp","assets/beton.c-BBRP-8xm.webp","assets/beton.h-yutlysjs.webp","assets/blatt.a-BbnuImJ2.webp","assets/blatt.c-idcLiWQU.webp","assets/boss-1-B1foT1qu.webp","assets/boss-10-BKw7Fy9P.webp","assets/cards-25-Dc_Ico6m.webp","assets/cards-250-Buk5o9n_.webp","assets/character-1-C7FvmYef.webp","assets/chests-10-2iwJpkrV.webp","assets/coins-1000-ZQbZKzi1.webp","assets/coins-10000-CDS8XSC5.webp","assets/correct-10-cg12Hs5a.webp","assets/correct-100-DJ4Zo4Lw.webp","assets/correct-1000-Ndb05xFD.webp","assets/correct-50-zoaL-s7Y.webp","assets/correct-500-B31L7Ho4.webp","assets/dachziegel.c-JMu6qmA6.webp","assets/dachziegel.h-DVuESTes.webp","assets/days-3-Crj3Ag0v.webp","assets/days-7-CufIOU-b.webp","assets/distance-1000-C9QZcfWK.webp","assets/dschungel.a-Dnz-S9eG.webp","assets/dschungel.c-C5ZBJEqJ.webp","assets/dschungelboden.c-Be7RZpTF.webp","assets/dschungelboden.h-B8GFms2h.webp","assets/duel-1-V658Zt32.webp","assets/erde.c-D48F3e4e.webp","assets/erde.h-C7EPjDWB.webp","assets/exam-1-DtF22akZ.webp","assets/exam-top-X4wJcdOj.webp","assets/fels.c-zSY67AZn.webp","assets/fels.h-BEUP1Gpu.webp","assets/fixed-10-DGtqLwh8.webp","assets/fixed-50-4CnEEd1B.webp","assets/flinn-C7lUEnH6.webp","assets/focus-1-CunLaMB4.webp","assets/gabarito-latin-ext-wght-normal-C-_vgDbo.woff2","assets/gabarito-latin-wght-normal-ZpvQqcqY.woff2","assets/games-1-D7UvMhfl.webp","assets/games-10-C4YPs31v.webp","assets/goal-1-zg28UPwx.webp","assets/gras.c-LPPFS49i.webp","assets/gras.h-C5Bmu6Ii.webp","assets/hard-25-BIddAehs.webp","assets/himmel.a-B0jaIUir.webp","assets/himmel.c-BURW0bvX.webp","assets/hoehle-CPQqxQ8s.webp","assets/holz.c-6A-afhTq.webp","assets/holz.h-BFIkeG2U.webp","assets/index-BZF7CfzX.css","assets/inter-cyrillic-ext-wght-normal-msQlbvh4.woff2","assets/inter-cyrillic-wght-normal-2agz58b6.woff2","assets/inter-greek-ext-wght-normal-B3KD7d9_.woff2","assets/inter-greek-wght-normal-Cya7PFu9.woff2","assets/inter-latin-ext-wght-normal-D1UEuuI2.woff2","assets/inter-latin-wght-normal-B-_oQOMI.woff2","assets/inter-vietnamese-wght-normal-DhWuCktV.woff2","assets/juna-pYIzd6pm.fig","assets/juna-vgcrJJWM.webp","assets/juna.c-Dyn0fQMy.webp","assets/juna.n-Cm9vGtbW.webp","assets/juna.p-BdtBmzPk.webp","assets/kacheln.c-DKpa4ZsL.webp","assets/kacheln.h-BW8Ccb1Z.webp","assets/kenji-Cue7OmvI.webp","assets/kies.c-P4hIGIIk.webp","assets/kies.h-D1_YLOZ6.webp","assets/klang.worker-DLD2I8CK.js","assets/lack.h-BIPStYyQ.webp","assets/laub.c-D9z8lq0G.webp","assets/laub.h-BOoWE1-x.webp","assets/lernseiten-DHhQ1cJS.css","assets/level-10-DVGicMgx.webp","assets/level-5-BGFTDziH.webp","assets/lia-Cp_NMZFm.webp","assets/local-ocr-worker-DXEXk4rv.js","assets/map-1-Dx8NX5FT.webp","assets/marathon-C4npessC.webp","assets/mastered-3-ZntJpBFL.webp","assets/material-1-DqD2B7fQ.webp","assets/metall.h-BIMpG70O.webp","assets/modes-all-Ba8BO6Kp.webp","assets/mosaik.c-BN9kPQIb.webp","assets/mosaik.h-BGQi8rFz.webp","assets/nische-DOMYbMbj.webp","assets/nova-ZCfLoful.webp","assets/pflaster.c-q-zckwXe.webp","assets/pflaster.h-Bv86WTKo.webp","assets/platten.c-Ce7mNwiR.webp","assets/platten.h-Bp4UPB9T.webp","assets/platz-DSAwXXMf.webp","assets/power-1-B-rNDYaW.webp","assets/power-all-BCtRfVuP.webp","assets/putz.c-C2YjFBqR.webp","assets/putz.h-DLAsCBz5.webp","assets/quader.c-BTcFed2v.webp","assets/quader.h-DUBB-Gf-.webp","assets/record-1-Bmlasqv7.webp","assets/regal-CCtKiI-y.webp","assets/relief.c-DCut7pNn.webp","assets/relief.h-BSzUMg62.webp","assets/riffel.c-dQmwqFfl.webp","assets/riffel.h-CaH6bL6U.webp","assets/rinde.c-CftWVE8P.webp","assets/rinde.h-wtQb51eg.webp","assets/robo-BheHJAP7.webp","assets/safe-1-CAig3IAS.webp","assets/schotter.c-D6siyWzE.webp","assets/schotter.h-BlpJO1yF.webp","assets/score-10000-Cu3aflqT.webp","assets/score-50000-CC4FcVqx.webp","assets/shield-1-BfZINvQ9.webp","assets/stadt-CP6MkycE.webp","assets/stars-24-bf1UlMUN.webp","assets/stars-all-BGTfTSTa.webp","assets/streak-10-atpDI4bf.webp","assets/streak-15-DuPQ-zhk.webp","assets/streak-20-XqhrWGPf.webp","assets/streak-3-BZdWSGR2.webp","assets/subjects-3-G6z_s-M_.webp","assets/subjects-6-DqnLqtpf.webp","assets/tempel-BU0oeNJd.webp","assets/tempelboden.c-CszS0wZ8.webp","assets/tempelboden.h-Cn7vwlTq.webp","assets/tempelstein.c-Ph8AZY1T.webp","assets/tempelstein.h-AIJC4Evc.webp","assets/time-10-ouvMX8EC.webp","assets/treasures-all-DzNUozav.webp","assets/ways-4-B33g2tLD.webp","assets/world-2-N_nKxDpQ.webp","assets/ziegel.c-C2_flhHA.webp","assets/ziegel.h-CVT3IEqj.webp","assets/zoe-CRTU_Kao.webp","index.html"];
const LATER = ["assets/ben-BNqABE6o.fig","assets/ben.c-DnCFqas_.webp","assets/ben.n-qrgVGqs7.webp","assets/ben.p-48QDnkLA.webp","assets/flinn-8OxNIxP-.fig","assets/flinn.c-Bvm2Ef4R.webp","assets/flinn.n-DvdY9qYM.webp","assets/flinn.p-8W_oWb3I.webp","assets/kenji-BiqnUakT.fig","assets/kenji.c-BwO3pE52.webp","assets/kenji.n-BRGQ0qt3.webp","assets/kenji.p-B1bv_DVE.webp","assets/lia-DOrBHGle.fig","assets/lia.c-KToc3pmu.webp","assets/lia.n-DZqnBusX.webp","assets/lia.p-BXT8Cvxy.webp","assets/nova-DPvwvrAv.fig","assets/nova.c-CefhKcdh.webp","assets/nova.n-DTUqOIdQ.webp","assets/nova.p-B67PLpJC.webp","assets/robo-zNcHg5yX.fig","assets/robo.c-nHRI_VUL.webp","assets/robo.n-DpCF7dIZ.webp","assets/robo.p-0PQUJWjP.webp","assets/zoe-CZRIjZvW.fig","assets/zoe.c-FEcncgGg.webp","assets/zoe.n-D0B_AAHT.webp","assets/zoe.p-CTzC6iEj.webp","assets/pdf-1mYuU7_p.js","assets/pdf-worker-DElOoSth.js","assets/pdf-worker-Dad3d635.js","assets/dateien-D4YxonrQ.js","assets/000-CSpl1m8a.bin","assets/001-CrfY5R5e.bin","assets/002-CD6YupME.bin","assets/003-BjO5QCXV.bin","assets/004-DcBjq65q.bin","assets/005-H45x21I2.bin","assets/006-DrmpLJMB.bin","assets/007-Czak_VMT.bin","assets/008-B81mvhdf.bin","assets/009-DWjaqwt9.bin","assets/010-CqSQhh0w.bin","assets/011-6H9vmKSw.bin","assets/012-T31st4dA.bin","assets/013-CtJxUQMa.bin","assets/014-qmtiGBHx.bin","assets/015-DkWZ4J8P.bin","assets/016-DtNVKljD.bin","assets/017-Cac1THjQ.bin","assets/018-a4Say0eT.bin","assets/019-DOWI0ZBp.bin","assets/020-A0Ih0tKk.bin","assets/021-Bht5u3ci.bin","assets/022-BRQL-PCf.bin","assets/023-CodL0Siy.bin","assets/024-FRNFcPOa.bin","assets/025-x6IyvblZ.bin","assets/026-DeNmanwL.bin","assets/027-C7pZjUeg.bin","assets/028-BojdzrtU.bin","assets/029-BJ-EZX5V.bin","assets/030-Ejp2YxA2.bin","assets/031-BsUejnC7.bin","assets/032-D_3uMx9n.bin","assets/033-B_xUxGmx.bin","assets/034-ukJsmaYy.bin","assets/035-B4Lt88NJ.bin","assets/036-Cis70n-X.bin","assets/037-Dnq7X9Qh.bin","assets/038-uzOPMICK.bin","assets/039-r_2xwPvu.bin","assets/040-Bd_WkfI9.bin","assets/041-BYjJNhtP.bin","assets/042-hdPoQEJi.bin","assets/043-CBDweHPe.bin","assets/044-CQNb-Xym.bin","assets/045-EGmcVwm0.bin","assets/046-B707GgYi.bin","assets/047-C3FtiXf5.bin","assets/048-C6aAM8Nx.bin","assets/049-BlrD8hCl.bin","assets/050-Dx7curga.bin","assets/051-C2zvTOH6.bin","assets/052-lSSdhUno.bin","assets/053-CV719SQT.bin","assets/054-BqxLOBQz.bin","assets/055-X3_HNPxe.bin","assets/056-Dgcimc1b.bin","assets/057-C7aZt2T2.bin","assets/058-DBC9pxYL.bin","assets/059-BKqitLSC.bin","assets/060-CNL2mlGr.bin","assets/061-DM_rIu6S.bin","assets/062-Bm6Q2O-C.bin","assets/063-Dvwqnqxq.bin","assets/064-DTwHRmRl.bin","assets/065-CCywVFMv.bin","assets/066-OHGpfWxq.bin","assets/067-BdutEB_6.bin","assets/068-PleSBd0p.bin","assets/069-BwLUimpR.bin","assets/070-DwEOl1hG.bin","assets/071-k-r7omBt.bin","assets/072-PRQ8oHLw.bin","assets/073-DxOMUHTq.bin","assets/074-8M_FrHLb.bin","assets/075-zDE0vYsO.bin","assets/076-BkuXZn25.bin","assets/077-vnZ_EDcB.bin","assets/078-B_C2KVOZ.bin","assets/079-CohFFYLD.bin","assets/080-R_pSHUQL.bin","assets/081-pDgRLhf9.bin","assets/082-CNJDoTPF.bin","assets/083-DdXDaEQG.bin","assets/084-ByQvn6GU.bin","assets/085-CTmgADOg.bin","assets/086-wvlwA1aC.bin","assets/087-DrPhxbn9.bin","assets/088-DAR8PUfK.bin","assets/089-DNlZY_i2.bin","assets/090-DHDCvv4q.bin","assets/091-DaSw2Bqv.bin","assets/092-CA-3GWlV.bin","assets/093-BsQ0-zER.bin","assets/094-XNq48eu9.bin","assets/095-Bgd9-28z.bin","assets/096-DvIDH0eo.bin","assets/097-Clgy3RF_.bin","assets/098-DaHxd2vT.bin","assets/099-CCGA30V_.bin","assets/100-B4PBvXov.bin","assets/101-K7saCqEM.bin","assets/102-BlV832MT.bin","assets/103-CYmPHiIY.bin","assets/104-CcVnD9Rh.bin","assets/105-BOI3ZNtl.bin","assets/106-D5ePlU0_.bin","assets/107-DREdUY4x.bin","assets/108-DXGa-7Ny.bin","assets/109-5Pm8IDpc.bin","assets/110-Cv_XNoev.bin","assets/111-DG6I3lvU.bin","assets/112-Du-ninNd.bin","assets/113-e6s4RrNK.bin","assets/114-B0ALl2XO.bin","assets/115-BtQeaOUL.bin","assets/116-tr571Y23.bin","assets/117-BKjJ5Zm2.bin","assets/118-B2NE1EWB.bin","assets/119-emGomLVM.bin","assets/120-B7O4EAjk.bin","assets/121-CPyPHmGv.bin","assets/122-Dl4rNKWr.bin","assets/123-DzgcT3gp.bin","assets/124-BUZ7PGJr.bin","assets/125-fzth5dgf.bin","assets/126-Cb0nab_C.bin","assets/127-BFChqRwR.bin","assets/128-BJZZqFFW.bin","assets/129-AJ6d9Pos.bin","assets/130-j2mSZI5T.bin","assets/131-B2jnxEe7.bin","assets/132-CBRPnoXY.bin","assets/133-BjZVPrtW.bin","assets/134-qKjMzI2e.bin","assets/135-gO0nxpzG.bin","assets/136-QTpVo8gJ.bin","assets/137-CImPSL0v.bin","assets/138-Dahibfpx.bin","assets/139-C19jijmG.bin","assets/140-DZ8Nn8bL.bin","assets/141-D142GOR0.bin","assets/142-DqcgIG6E.bin","assets/143-8kZ2pvVR.bin","assets/144-BMx1wE-K.bin","assets/145-B9Y1jB_O.bin","assets/146-Dgbr-ndh.bin","assets/147-D-n-xjm6.bin","assets/148-BX2zB11a.bin","assets/149-CWqG-F7K.bin","assets/150-C_vFW2Vb.bin","assets/151-Bo6wEIc7.bin","assets/152-DMTk9AL4.bin","assets/153-DAMP2qW1.bin","assets/154-Bm-5Nd27.bin","assets/155-B-I8pQQU.bin","assets/156-DK_9_ITW.bin","assets/157-BvdiwFsK.bin","assets/158--EJh2QSH.bin","assets/159-Dx_2pq-E.bin","assets/160-BKDWr0nx.bin","assets/161-BIqEK7Hu.bin","assets/162-Dzg9EN2O.bin","assets/163-CD3Gg0Up.bin","assets/164-DWJTGVF0.bin","assets/165-BYhpV7UX.bin","assets/166-BAAxwPkk.bin","assets/167-CWivWlAZ.bin","assets/168-DO9M53m-.bin","assets/169-Z1GDG4_q.bin","assets/170-5x79sANb.bin","assets/171-vEnj4VIr.bin","assets/172-C0PPOcjA.bin","assets/173-DnFDRTwt.bin","assets/174-Dar3huzA.bin","assets/175-CjABZ8kc.bin","assets/176-vxsTq_KC.bin","assets/177-Dh32NRQw.bin","assets/178-Cq_FWVOU.bin","assets/179-BdfQCBtI.bin","assets/180-B5ig37_i.bin","assets/181-CwozAKL8.bin","assets/182-DdixNM9x.bin","assets/183-CeDOUDOl.bin","assets/184-BidD1Fh1.bin","assets/185-DdtrTINI.bin","assets/186-BDegUaec.bin","assets/187-Bo6sGPU9.bin","assets/188-Bksa9EaL.bin","assets/189-DBjrvpaA.bin","assets/190-BcMzfBYS.bin","assets/191-DEbTZmDI.bin","assets/192-Bm0wLTq0.bin","assets/193-B1ZAFrtX.bin","assets/194-vQkJNai-.bin","assets/195-Dp26WyTX.bin","assets/196-YBVD5yAA.bin","assets/197-DmGSrfhR.bin","assets/198-CsH8K77n.bin","assets/199-B2NBI5RS.bin","assets/200-HzODpUwW.bin","assets/201-BZoFABOU.bin","assets/202-CxQfpT6u.bin","assets/203-By4Xc5Nx.bin","assets/204--RgQTscJ.bin","assets/205-ATwB5ckW.bin","assets/206-BkDyZKOE.bin","assets/207-5iwWu6VT.bin","assets/208-BQh9ofaq.bin","assets/209-C8yb7Xth.bin","assets/210-Bt6_Iboz.bin","assets/211-CdoTBFxz.bin","assets/212-CFi1MASx.bin","assets/213-BUTI41PF.bin","assets/214-DZr8cvaK.bin","assets/215-DG4Ji6x8.bin","assets/216-DTDhXxoH.bin","assets/217-B9OT7yoM.bin"];
const CACHE = `vocab-runner-${VERSION}`;
const SCOPE = new URL('./', self.location.href).pathname;
const full = (f) => new URL(f, self.location.href).href;
// Die Dateinamen enthalten Prüfsummen: Gleiche Adresse heißt gleicher Inhalt, egal welche Kopfzeilen der Server schickt
const ANY = { ignoreVary: true };
/** So lange (ms) darf die Seite aus dem Netz auf sich warten lassen, bevor die gespeicherte Fassung öffnet */
const PATIENCE = 4000;

/** Figuren und Aufnahmen aus dem Vorrat der vorigen Fassung übernehmen (nur unveränderte Dateien, der Name enthält ihre Prüfsumme). */
async function carryOver(to) {
  const wanted = new Set(LATER.map(full));
  for (const name of await caches.keys()) {
    if (!name.startsWith('vocab-runner-') || name === CACHE) continue;
    const from = await caches.open(name);
    for (const req of await from.keys()) if (wanted.has(req.url)) await to.put(req, await from.match(req, ANY));
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(FILES.map(full));
      await carryOver(cache).catch(() => {});
      await self.skipWaiting();
    })(),
  );
});

// Die Seite meldet, welche Figuren zu sehen waren
self.addEventListener('message', (event) => {
  const keep = event.data?.keep;
  if (!Array.isArray(keep)) return;
  const known = new Set([...FILES, ...LATER].map(full));
  const start = full('start/'); // Bilder der Startwelt: nur Ort und Figur, die gerade gewählt sind
  event.waitUntil(
    caches.open(CACHE).then((c) => Promise.all(keep.filter((u) => known.has(u) || String(u).startsWith(start)).map(async (u) => (await c.match(u, ANY)) || c.add(u).catch(() => {})))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('vocab-runner-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  if (url.pathname.startsWith(`${SCOPE}ocr/`)) return;

  if (req.mode === 'navigate') {
    const page = new URL('./', self.location.href).href;
    const saved = () => caches.match(page, ANY);
    const net = fetch(req).then(async (res) => {
      if (res.ok) {
        const copy = res.clone();
        void caches.open(CACHE).then((c) => c.put(page, copy));
      }
      // Störung beim Anbieter: lieber die gespeicherte Fassung als eine Fehlerseite
      return res.status >= 500 ? (await saved()) || res : res;
    });
    // Zähes Netz (volles WLAN, Funkloch): nicht bis zum Zeitlimit des Browsers warten. Kommt die neue Fassung doch noch,
    // liegt sie für das nächste Mal bereit.
    const slow = new Promise((ok) => setTimeout(ok, PATIENCE)).then(saved).then((r) => r || net);
    event.waitUntil(net.catch(() => {}));
    event.respondWith(Promise.race([net, slow]).catch(() => saved().then((r) => r || Response.error())));
    return;
  }

  event.respondWith(
    caches.match(req, ANY).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            void caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
