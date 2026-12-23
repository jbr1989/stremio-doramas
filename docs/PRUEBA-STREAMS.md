# Prueba de streams: todas las fuentes, por servidor

Generado el 24/12/2026 desde `/debug-all?n=10` (wrangler dev local). 511 filas, 71 grupos, 120 episodios probados.

Notas:
- Streams crudos: sin caché KV ni filtro `isDecoyUrl`.
- `external` (🌐) no reproduce: es un enlace al sitio. Solo `hls` y `mp4` cuentan como reproducibles.
- Las filas `localhost → <host>` pasan por Deno en `localhost:8000` (`deno run -A deno/fetch.ts`); se agrupan por el host del embed o del vídeo (`url=` / `u=`).

## Resumen

| Grupo | Filas | Tipos |
|---|---|---|
| ok | 32 | external 32 |
| localhost → bysekoze.com | 25 | mp4 17, hls 8 |
| localhost → vk.com | 21 | mp4 21 |
| localhost → lulustream.com | 17 | mp4 17 |
| localhost → morencius.com | 17 | hls 11, mp4 6 |
| pandrama.vip | 17 | hls 17 |
| streamtape | 16 | external 16 |
| bysesukior | 15 | external 15 |
| goofy-banana | 15 | external 15 |
| localhost → bysesukior.com | 15 | hls 15 |
| localhost → goofy-banana.com | 15 | hls 15 |
| abyssplayer | 13 | external 13 |
| bysevepoin | 12 | external 12 |
| localhost → bysevepoin.com | 12 | hls 12 |
| localhost → voe.sx | 12 | hls 12 |
| morencius | 11 | external 11 |
| dsvplay | 10 | external 10 |
| localhost → hlscdn.vip | 10 | mp4 10 |
| localhost → kdmv.zudrama.top | 10 | mp4 10 |
| localhost → luluvdo.com | 10 | hls 10 |
| localhost → mega.nz | 10 | hls 10 |
| localhost → mixdrop.top | 10 | hls 10 |
| luluvdo | 10 | external 10 |
| mega | 10 | external 10 |
| mixdrop | 10 | external 10 |
| mp4upload | 10 | external 10 |
| player | 10 | external 10 |
| savefiles | 10 | external 10 |
| OneTouch | 9 | hls 9 |
| bysekoze | 8 | external 8 |
| dwish | 6 | external 6 |
| KissKH | 6 | mp4 6 |
| localhost → dwish.pro | 6 | hls 6 |
| localhost → ok.ru | 6 | mp4 6 |
| localhost → player.abyssplayer.com | 6 | mp4 6 |
| localhost → primeload.co | 6 | hls 6 |
| localhost → streamtape.com | 6 | hls 6 |
| primeload | 6 | external 6 |
| localhost → minochinos.com | 5 | hls 5 |
| minochinos | 5 | external 5 |
| localhost → dzen.ru | 4 | mp4 4 |
| localhost → play.d.tube | 4 | mp4 4 |
| hgcloud | 3 | external 3 |
| localhost → hgcloud.to | 3 | hls 3 |
| localhost → vkvideo.ru | 3 | mp4 3 |
| sendvid | 3 | external 3 |
| callistanise | 2 | external 2 |
| ghbrisk | 2 | external 2 |
| localhost → callistanise.com | 2 | hls 2 |
| localhost → ghbrisk.com | 2 | hls 2 |
| localhost → ty1053vs.cloudatacdn.com | 2 | mp4 2 |
| vk | 2 | external 2 |
| aapanel.devcorp.me | 1 | hls 1 |
| embedorigin | 1 | external 1 |
| localhost → dc571so.cloudatacdn.com | 1 | mp4 1 |
| localhost → de570ml.cloudatacdn.com | 1 | mp4 1 |
| localhost → e327l.cloudatacdn.com | 1 | mp4 1 |
| localhost → ek949jg.cloudatacdn.com | 1 | mp4 1 |
| localhost → embedorigin.cc | 1 | hls 1 |
| localhost → hls11.cdnvideo11.shop | 1 | hls 1 |
| localhost → l1051oqw.cloudatacdn.com | 1 | mp4 1 |
| localhost → mc289i.cloudatacdn.com | 1 | mp4 1 |
| localhost → pp249oo.cloudatacdn.com | 1 | mp4 1 |
| localhost → r1148gsx.cloudatacdn.com | 1 | mp4 1 |
| localhost → rs318f.cloudatacdn.com | 1 | mp4 1 |
| localhost → s248dk.cloudatacdn.com | 1 | mp4 1 |
| localhost → sbplay2.xyz | 1 | hls 1 |
| localhost → tr232gd.cloudatacdn.com | 1 | mp4 1 |
| localhost → we1047lp.cloudatacdn.com | 1 | mp4 1 |
| localhost → x319o.cloudatacdn.com | 1 | mp4 1 |
| sbplay2 | 1 | external 1 |

## ok (32)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dlat | dlat:bon-appetit-majestad-1x1 | external | Doramas Latino 🌐 | https://ok.ru/videoembed/9866662578698?nochat=1 |
| dlat | dlat:bon-appetit-majestad-1x2 | external | Doramas Latino 🌐 | https://ok.ru/videoembed/9876505561610?nochat=1 |
| dlat | dlat:bon-appetit-majestad-1x3 | external | Doramas Latino 🌐 | https://ok.ru/videoembed/9892732013066?nochat=1 |
| dlat | dlat:humana-por-accidente-1x1 | external | Doramas Latino 🌐 | https://ok.ru/videoembed/11076365453834?nochat=1 |
| dlat | dlat:humana-por-accidente-1x2 | external | Doramas Latino 🌐 | https://ok.ru/videoembed/11239215204874?nochat=1 |
| dlat | dlat:humana-por-accidente-1x3 | external | Doramas Latino 🌐 | https://ok.ru/videoembed/11239197116938?nochat=1 |
| dlat | dlat:como-se-traduce-este-amor-1x1 | external | Doramas Latino 🌐 | https://ok.ru/videoembed/11076358310410?nochat=1 |
| dlat | dlat:como-se-traduce-este-amor-1x2 | external | Doramas Latino 🌐 | https://ok.ru/videoembed/11076358441482?nochat=1 |
| dlat | dlat:como-se-traduce-este-amor-1x3 | external | Doramas Latino 🌐 | https://ok.ru/videoembed/11076358244874?nochat=1 |
| dlat | dlat:buen-chico-1x1 | external | Doramas Latino 🌐 | https://ok.ru/videoembed/9456233548343?nochat=1 |
| yandi | yandi:ep:gift-1x1 | external | Yandispoiler 🌐 | https://ok.ru/videoembed/17999561493217 |
| yandi | yandi:ep:gift-1x1 | external | Yandispoiler 🌐 | https://ok.ru/videoembed/17999439858401 |
| yandi | yandi:ep:gift-1x2 | external | Yandispoiler 🌐 | https://ok.ru/videoembed/18018000308961 |
| yandi | yandi:ep:gift-1x3 | external | Yandispoiler 🌐 | https://ok.ru/videoembed/18106386156257 |
| yandi | yandi:ep:sacred-jewel-1x1 | external | Yandispoiler 🌐 | https://ok.ru/videoembed/18004224117473 |
| yandi | yandi:ep:sacred-jewel-1x2 | external | Yandispoiler 🌐 | https://ok.ru/videoembed/18018545175265 |
| yandi | yandi:ep:sacred-jewel-1x3 | external | Yandispoiler 🌐 | https://ok.ru/videoembed/18122433759969 |
| yandi | yandi:ep:nine-to-six-1x1 | external | Yandispoiler 🌐 | https://ok.ru/videoembed/17841041115873 |
| yandi | yandi:ep:nine-to-six-1x1 | external | Yandispoiler 🌐 | https://ok.ru/videoembed/17840809839329 |
| dsub | dsub:2026/10/el-escandalo-capitulo-01 | external | DoramaSub 🌐 | https://ok.ru/video/16888194206433 |
| dsub | dsub:2026/10/el-escandalo-capitulo-01 | external | DoramaSub 🌐 | https://ok.ru/video/16874471754465 |
| dsub | dsub:2026/10/el-escandalo-capitulo-02 | external | DoramaSub 🌐 | https://ok.ru/video/16888194403041 |
| dsub | dsub:2026/10/el-escandalo-capitulo-02 | external | DoramaSub 🌐 | https://ok.ru/video/16888174873313 |
| dsub | dsub:2026/10/el-escandalo-capitulo-03 | external | DoramaSub 🌐 | https://ok.ru/video/16888194337505 |
| dsub | dsub:2026/10/el-escandalo-capitulo-03 | external | DoramaSub 🌐 | https://ok.ru/video/16888175004385 |
| dsub | dsub:2026/07/exceso-de-amor-capitulo-01 | external | DoramaSub 🌐 | https://ok.ru/video/16080756476641 |
| dsub | dsub:2026/07/exceso-de-amor-capitulo-02 | external | DoramaSub 🌐 | https://ok.ru/video/16080884927201 |
| dsub | dsub:2026/07/exceso-de-amor-capitulo-03 | external | DoramaSub 🌐 | https://ok.ru/video/16081304357601 |
| dsub | dsub:2026/07/exceso-de-amor-capitulo-01 | external | DoramaSub 🌐 | https://ok.ru/video/16080756476641 |
| dsub | dsub:2026/07/exceso-de-amor-capitulo-02 | external | DoramaSub 🌐 | https://ok.ru/video/16080884927201 |
| dsub | dsub:2026/07/exceso-de-amor-capitulo-03 | external | DoramaSub 🌐 | https://ok.ru/video/16081304357601 |
| dsub | dsub:2026/07/el-palacio-del-este-capitulo-01 | external | DoramaSub 🌐 | https://ok.ru/video/16053985282785 |

## localhost → bysekoze.com (25)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| pandrama | pandrama:4662:ep:161507 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fc5apy1jydtb1 |
| pandrama | pandrama:4662:ep:161548 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fbwpo0hyl62k9 |
| pandrama | pandrama:4662:ep:161569 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2F1d9jasxs07a7 |
| pandrama | pandrama:4797:ep:173135 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fu3mbtym9t2vk |
| pandrama | pandrama:4797:ep:173135 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fdynuw1fyq8xq |
| pandrama | pandrama:4797:ep:173222 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fas3q6wtyv1rt |
| pandrama | pandrama:4797:ep:173222 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fy87tc06r9666 |
| pandrama | pandrama:4797:ep:175406 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fc63ax5vog9fi |
| pandrama | pandrama:4797:ep:175406 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2F1s88h2xtnu06 |
| pandrama | pandrama:3025:ep:161907 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fiss5qp838jwk |
| pandrama | pandrama:3025:ep:161907 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fp25ppspmsa85 |
| pandrama | pandrama:3025:ep:161914 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fap0j7acj7suv |
| pandrama | pandrama:3025:ep:161914 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2F5wirzy1q906f |
| pandrama | pandrama:3025:ep:161920 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2F9ss9y2jmlzul |
| pandrama | pandrama:3025:ep:161920 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fhshs86cgqzi9 |
| pandrama | pandrama:4636:ep:157572 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fua9h0bgmiuji |
| pandrama | pandrama:4636:ep:157572 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Flg7yeh4n44py |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fjggj6i4f5l2d%2F |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x2 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fqinwm4zvqx75%2F |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x3 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2F0icr4z5dqcl0%2F |
| dyt | dyt:acaramelados-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Ftxjn52aiyjb6%2F |
| dyt | dyt:acaramelados-latino-1x2 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2F2koq0w70ea1g%2F |
| dyt | dyt:acaramelados-latino-1x3 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2F9edyboi5pj5v%2F |
| dyt | dyt:our-sticky-love-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fgkrms9sjt7rn%2F |
| dyt | dyt:nos-vemos-en-la-oficina-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysekoze.com%2Fe%2Fmq2hwj8h0vqd%2F |

## localhost → vk.com (21)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| pandrama | pandrama:4662:ep:161507 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456243478 |
| pandrama | pandrama:4662:ep:161507 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456242334 |
| pandrama | pandrama:4662:ep:161548 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456243479 |
| pandrama | pandrama:4662:ep:161548 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456242374 |
| pandrama | pandrama:4662:ep:161569 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456243480 |
| pandrama | pandrama:4662:ep:161569 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456242499 |
| pandrama | pandrama:4797:ep:173135 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456244698 |
| pandrama | pandrama:4797:ep:173135 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456244699 |
| pandrama | pandrama:4797:ep:173222 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456244711 |
| pandrama | pandrama:4797:ep:173222 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456244713 |
| pandrama | pandrama:4797:ep:175406 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456245020 |
| pandrama | pandrama:4797:ep:175406 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456245022 |
| pandrama | pandrama:3025:ep:161907 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456243422 |
| pandrama | pandrama:3025:ep:161907 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456243263 |
| pandrama | pandrama:3025:ep:161914 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456243264 |
| pandrama | pandrama:3025:ep:161914 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456243423 |
| pandrama | pandrama:3025:ep:161920 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456243265 |
| pandrama | pandrama:3025:ep:161920 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456243424 |
| pandrama | pandrama:4636:ep:157572 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456242670 |
| pandrama | pandrama:4636:ep:157572 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D484380196%26id%3D456242671 |
| pandrama | pandrama:4636:ep:157572 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvk.com%2Fvideo_ext.php%3Foid%3D-242698466%26id%3D456239061 |

## localhost → lulustream.com (17)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| pandrama | pandrama:4662:ep:161507 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2Fd1hwi9oipe2o |
| pandrama | pandrama:4662:ep:161548 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2Fh3rry26cxyaw |
| pandrama | pandrama:4662:ep:161569 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2Fnip2zznk3nen |
| pandrama | pandrama:4797:ep:173135 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2F4fqtt5jvb80z |
| pandrama | pandrama:4797:ep:173135 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2Fc4x4bl693m03 |
| pandrama | pandrama:4797:ep:173222 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2Fcmr7hac237oo |
| pandrama | pandrama:4797:ep:173222 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2F8ebdl3vt2myf |
| pandrama | pandrama:4797:ep:175406 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2Fl2hplv92x6gc |
| pandrama | pandrama:4797:ep:175406 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2F2j32sabfwyrk |
| pandrama | pandrama:3025:ep:161907 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2Fldv0mvkr2qgl |
| pandrama | pandrama:3025:ep:161907 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2F7o2qjivl6ix2 |
| pandrama | pandrama:3025:ep:161914 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2F3eqqpkcl95oc |
| pandrama | pandrama:3025:ep:161914 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2F50xrsfpyotna |
| pandrama | pandrama:3025:ep:161920 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2Flb828nolbh6b |
| pandrama | pandrama:3025:ep:161920 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2Fikw785z4sqfk |
| pandrama | pandrama:4636:ep:157572 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2Fhh5py0j859go |
| pandrama | pandrama:4636:ep:157572 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Flulustream.com%2Fe%2Fjlvmowyhvn19 |

## localhost → morencius.com (17)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:gift-1x1 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2F4pr0aow3iq8c |
| yandi | yandi:ep:gift-1x1 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2F1dcv2yqbrndy |
| yandi | yandi:ep:gift-1x2 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2Fmq1di8j04q9s |
| yandi | yandi:ep:gift-1x3 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2Fiafgi25d3ygw |
| yandi | yandi:ep:sacred-jewel-1x1 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2Fwyt2kbetwg75 |
| yandi | yandi:ep:sacred-jewel-1x2 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2Fbq3t2aq8uwr1 |
| yandi | yandi:ep:yunchus-vengeance-1x1 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2Fc0f8aipxst1m |
| yandi | yandi:ep:yunchus-vengeance-1x2 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2Foq4v0vtvgoja |
| yandi | yandi:ep:yunchus-vengeance-1x3 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2Fselbi15f9kpa |
| yandi | yandi:ep:nine-to-six-1x1 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2Fccumcdwncm1v |
| yandi | yandi:ep:nine-to-six-1x1 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2F5c2rwr84j2l6 |
| pandrama | pandrama:4797:ep:173135 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2Fqnuaoud9eson |
| pandrama | pandrama:4797:ep:173135 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2F94l9c9fh416r |
| pandrama | pandrama:4797:ep:173222 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2Fvw83mn0boevw |
| pandrama | pandrama:4797:ep:173222 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2Fci31giw1husu |
| pandrama | pandrama:4797:ep:175406 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2Fdx0vy1grs8en |
| pandrama | pandrama:4797:ep:175406 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fmorencius.com%2Fembed%2F36ffbfc787o4 |

## pandrama.vip (17)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| pandrama | pandrama:4662:ep:161507 | hls | Pandrama HLS | https://pandrama.vip/hls/fool-in-love/fbba8412eb0316406d2935f91d3aeb67.m3u8 |
| pandrama | pandrama:4662:ep:161548 | hls | Pandrama HLS | https://pandrama.vip/hls/fool-in-love/e3b4f0dbb6208bd46de801edd612bff6.m3u8 |
| pandrama | pandrama:4662:ep:161569 | hls | Pandrama HLS | https://pandrama.vip/hls/fool-in-love/107e8f37897b094a852581e62cf88eef.m3u8 |
| pandrama | pandrama:4797:ep:173135 | hls | Pandrama HLS | https://pandrama.vip/hls/nine-to-six-latino/6f847e27ed8e8828ce82ad5c3c9bc758.m3u8 |
| pandrama | pandrama:4797:ep:173135 | hls | Pandrama HLS | https://pandrama.vip/hls/nine-to-six/64772f8eb56bea56a2945d5ad245d3f2.m3u8 |
| pandrama | pandrama:4797:ep:173222 | hls | Pandrama HLS | https://pandrama.vip/hls/nine-to-six/4f208b18a1b322f1a5f266c8535dfcd9.m3u8 |
| pandrama | pandrama:4797:ep:173222 | hls | Pandrama HLS | https://pandrama.vip/hls/nine-to-six-latino/ddbcb142aa197d84cd3e9e895aaff30a.m3u8 |
| pandrama | pandrama:4797:ep:175406 | hls | Pandrama HLS | https://pandrama.vip/hls/nine-to-six/40712060994260eeea265ab336fd9641.m3u8 |
| pandrama | pandrama:4797:ep:175406 | hls | Pandrama HLS | https://pandrama.vip/hls/nine-to-six-latino/d382221026429dc122aadc55f8b994dd.m3u8 |
| pandrama | pandrama:3025:ep:161907 | hls | Pandrama HLS | https://pandrama.vip/hls/the-remarried-empress/87f1c10f7cf947816ef71030bbeff3d3.m3u8 |
| pandrama | pandrama:3025:ep:161907 | hls | Pandrama HLS | https://pandrama.vip/hls/the-remarried-empress-latino/556addc0969db9475b7c9754cf5348e4.m3u8 |
| pandrama | pandrama:3025:ep:161914 | hls | Pandrama HLS | https://pandrama.vip/hls/the-remarried-empress/e530f750cbec364c60f44e604b6c9bb1.m3u8 |
| pandrama | pandrama:3025:ep:161914 | hls | Pandrama HLS | https://pandrama.vip/hls/the-remarried-empress-latino/4809afce0aecf8f91fdf8987ec8b3870.m3u8 |
| pandrama | pandrama:3025:ep:161920 | hls | Pandrama HLS | https://pandrama.vip/hls/the-remarried-empress-latino/330ea32863862764fd54326b44d84747.m3u8 |
| pandrama | pandrama:3025:ep:161920 | hls | Pandrama HLS | https://pandrama.vip/hls/the-remarried-empress/ff21c869304012263436fc6e687cbe11.m3u8 |
| pandrama | pandrama:4636:ep:157572 | hls | Pandrama HLS | https://pandrama.vip/hls/love-in-disguise-spanish/00be900bdd91e9ac774ccffcdeed1022.m3u8 |
| pandrama | pandrama:4636:ep:157572 | hls | Pandrama HLS | https://pandrama.vip/hls/love-in-disguise/57b9a00ec6310104c097b16e8ae0ca0d.m3u8 |

## streamtape (16)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:gift-1x3 | external | Yandispoiler 🌐 | https://streamtape.com/e/BbKoG7B4PYUy0xW |
| dflix | dflix:my-boss-i-love-you-1x1 | external | Doramasflix 🌐 | https://streamtape.com/e/JqbAoQG6b2HjxQ8 |
| dflix | dflix:my-boss-i-love-you-1x2 | external | Doramasflix 🌐 | https://streamtape.com/e/XrjQj7bZO7UDpD4 |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x1 | external | DoramasYT 🌐 | https://streamtape.com/e/wdJywDAxMgcJ84m/01-WhatsWrongWithSecretaryKim.mp4 |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x2 | external | DoramasYT 🌐 | https://streamtape.com/e/YVDo12pMbpFvgrY/02-WhatsWrongWithSecretaryKim.mp4 |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x3 | external | DoramasYT 🌐 | https://streamtape.com/e/QXRjKvP8bjH0b2V/03-WhatsWrongWithSecretaryKim.mp4 |
| dyt | dyt:acaramelados-latino-1x1 | external | DoramasYT 🌐 | https://streamtape.com/e/oMgPZbBgLJfJmew/01-Acaramelados_Lat.mp4 |
| dyt | dyt:acaramelados-latino-1x2 | external | DoramasYT 🌐 | https://streamtape.com/e/R4pKBmDKGLtLMd/02-Acaramelados_Lat.mp4 |
| dyt | dyt:acaramelados-latino-1x3 | external | DoramasYT 🌐 | https://streamtape.com/e/JDMJpdmko7tj8dJ/03-Acaramelados_Lat.mp4 |
| dyt | dyt:our-sticky-love-1x1 | external | DoramasYT 🌐 | https://streamtape.com/e/BvjY94rrWvImZ9/01-Acaramelados_.mp4 |
| dyt | dyt:our-sticky-love-1x2 | external | DoramasYT 🌐 | https://streamtape.com/e/7q9BAedaPQI4br/02-Acaramelados_.mp4 |
| dyt | dyt:our-sticky-love-1x3 | external | DoramasYT 🌐 | https://streamtape.com/e/vYV2GyJ9LgsDQ7/03-Acaramelados_.mp4 |
| dyt | dyt:nos-vemos-en-la-oficina-latino-1x1 | external | DoramasYT 🌐 | https://streamtape.com/e/YDjOKjJk7XFvXwj/01-Nos.Vemos.En.La.Oficina.Lat.mp4 |
| dsub | dsub:2026/10/el-escandalo-capitulo-01 | external | DoramaSub 🌐 | https://streamtape.com/e/klBa9Xeew1FP6X |
| dsub | dsub:2026/10/el-escandalo-capitulo-02 | external | DoramaSub 🌐 | https://streamtape.com/e/p4wzd7GJZ6IrkKX |
| dsub | dsub:2026/10/el-escandalo-capitulo-03 | external | DoramaSub 🌐 | https://streamtape.com/e/a0MbX4kavAtxkel |

## bysesukior (15)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| tudorama | tudorama:signal-2x1 | external | TuDorama 🌐 | https://bysesukior.com/e/m13h7frwgwdh |
| tudorama | tudorama:signal-2x2 | external | TuDorama 🌐 | https://bysesukior.com/e/nn9nyploelnp |
| tudorama | tudorama:signal-2x3 | external | TuDorama 🌐 | https://bysesukior.com/e/4uz3g5w2sowq |
| tudorama | tudorama:tantara-1x1 | external | TuDorama 🌐 | https://bysesukior.com/e/cqs3zj6rv3uk |
| tudorama | tudorama:tantara-1x1 | external | TuDorama 🌐 | https://bysesukior.com/e/2pgktzuetwnz |
| tudorama | tudorama:tantara-1x2 | external | TuDorama 🌐 | https://bysesukior.com/e/mxfuye46uwyx |
| tudorama | tudorama:tantara-1x2 | external | TuDorama 🌐 | https://bysesukior.com/e/g8ys9fr7zxbv |
| tudorama | tudorama:tantara-1x3 | external | TuDorama 🌐 | https://bysesukior.com/e/20trywq3sv6d |
| tudorama | tudorama:tantara-1x3 | external | TuDorama 🌐 | https://bysesukior.com/e/qwsd9q2fw15j |
| tudorama | tudorama:family-matters-2x1 | external | TuDorama 🌐 | https://bysesukior.com/e/fjt6inzrbi1m |
| tudorama | tudorama:family-matters-2x2 | external | TuDorama 🌐 | https://bysesukior.com/e/0exbcen7cqca |
| tudorama | tudorama:gift-1x1 | external | TuDorama 🌐 | https://bysesukior.com/e/xrdo3wan1zdt |
| tudorama | tudorama:gift-1x1 | external | TuDorama 🌐 | https://bysesukior.com/e/fu867d8nphd1 |
| tudorama | tudorama:gift-1x2 | external | TuDorama 🌐 | https://bysesukior.com/e/da28km3jfbpy |
| tudorama | tudorama:gift-1x2 | external | TuDorama 🌐 | https://bysesukior.com/e/w9njvswxlr2w |

## goofy-banana (15)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| tudorama | tudorama:signal-2x1 | external | TuDorama 🌐 | https://goofy-banana.com/e/lah4w5xhneyg |
| tudorama | tudorama:signal-2x2 | external | TuDorama 🌐 | https://goofy-banana.com/e/khtzcevhut3v |
| tudorama | tudorama:signal-2x3 | external | TuDorama 🌐 | https://goofy-banana.com/e/knlpgyl6ip3n |
| tudorama | tudorama:tantara-1x1 | external | TuDorama 🌐 | https://goofy-banana.com/e/xxejbza9pp5f |
| tudorama | tudorama:tantara-1x1 | external | TuDorama 🌐 | https://goofy-banana.com/e/mtjmn9jbnwny |
| tudorama | tudorama:tantara-1x2 | external | TuDorama 🌐 | https://goofy-banana.com/e/xwx8didffke8 |
| tudorama | tudorama:tantara-1x2 | external | TuDorama 🌐 | https://goofy-banana.com/e/xquomb61mhdg |
| tudorama | tudorama:tantara-1x3 | external | TuDorama 🌐 | https://goofy-banana.com/e/x6zsinormlg0 |
| tudorama | tudorama:tantara-1x3 | external | TuDorama 🌐 | https://goofy-banana.com/e/zjfslmsczun1 |
| tudorama | tudorama:family-matters-2x1 | external | TuDorama 🌐 | https://goofy-banana.com/e/fl9gf4wqvjvz |
| tudorama | tudorama:family-matters-2x2 | external | TuDorama 🌐 | https://goofy-banana.com/e/qbjwwhsu8yaz |
| tudorama | tudorama:gift-1x1 | external | TuDorama 🌐 | https://goofy-banana.com/e/kt7akvthmafk |
| tudorama | tudorama:gift-1x1 | external | TuDorama 🌐 | https://goofy-banana.com/e/gboxmlrseadf |
| tudorama | tudorama:gift-1x2 | external | TuDorama 🌐 | https://goofy-banana.com/e/xxglrfmbrybn |
| tudorama | tudorama:gift-1x2 | external | TuDorama 🌐 | https://goofy-banana.com/e/8qtl5qifqhwm |

## localhost → bysesukior.com (15)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| tudorama | tudorama:signal-2x1 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2Fm13h7frwgwdh |
| tudorama | tudorama:signal-2x2 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2Fnn9nyploelnp |
| tudorama | tudorama:signal-2x3 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2F4uz3g5w2sowq |
| tudorama | tudorama:tantara-1x1 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2Fcqs3zj6rv3uk |
| tudorama | tudorama:tantara-1x1 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2F2pgktzuetwnz |
| tudorama | tudorama:tantara-1x2 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2Fmxfuye46uwyx |
| tudorama | tudorama:tantara-1x2 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2Fg8ys9fr7zxbv |
| tudorama | tudorama:tantara-1x3 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2F20trywq3sv6d |
| tudorama | tudorama:tantara-1x3 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2Fqwsd9q2fw15j |
| tudorama | tudorama:family-matters-2x1 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2Ffjt6inzrbi1m |
| tudorama | tudorama:family-matters-2x2 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2F0exbcen7cqca |
| tudorama | tudorama:gift-1x1 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2Fxrdo3wan1zdt |
| tudorama | tudorama:gift-1x1 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2Ffu867d8nphd1 |
| tudorama | tudorama:gift-1x2 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2Fda28km3jfbpy |
| tudorama | tudorama:gift-1x2 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysesukior.com%2Fe%2Fw9njvswxlr2w |

## localhost → goofy-banana.com (15)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| tudorama | tudorama:signal-2x1 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2Flah4w5xhneyg |
| tudorama | tudorama:signal-2x2 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2Fkhtzcevhut3v |
| tudorama | tudorama:signal-2x3 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2Fknlpgyl6ip3n |
| tudorama | tudorama:tantara-1x1 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2Fxxejbza9pp5f |
| tudorama | tudorama:tantara-1x1 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2Fmtjmn9jbnwny |
| tudorama | tudorama:tantara-1x2 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2Fxwx8didffke8 |
| tudorama | tudorama:tantara-1x2 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2Fxquomb61mhdg |
| tudorama | tudorama:tantara-1x3 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2Fx6zsinormlg0 |
| tudorama | tudorama:tantara-1x3 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2Fzjfslmsczun1 |
| tudorama | tudorama:family-matters-2x1 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2Ffl9gf4wqvjvz |
| tudorama | tudorama:family-matters-2x2 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2Fqbjwwhsu8yaz |
| tudorama | tudorama:gift-1x1 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2Fkt7akvthmafk |
| tudorama | tudorama:gift-1x1 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2Fgboxmlrseadf |
| tudorama | tudorama:gift-1x2 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2Fxxglrfmbrybn |
| tudorama | tudorama:gift-1x2 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fgoofy-banana.com%2Fe%2F8qtl5qifqhwm |

## abyssplayer (13)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| tudorama | tudorama:signal-2x1 | external | TuDorama 🌐 | https://abyssplayer.com/Cwnsnubm6 |
| tudorama | tudorama:signal-2x2 | external | TuDorama 🌐 | https://abyssplayer.com/Za_Kc7ZXc |
| tudorama | tudorama:signal-2x3 | external | TuDorama 🌐 | https://abyssplayer.com/xezg0oGRN |
| tudorama | tudorama:tantara-1x1 | external | TuDorama 🌐 | https://abyssplayer.com/AWpUziGf5 |
| tudorama | tudorama:tantara-1x1 | external | TuDorama 🌐 | https://abyssplayer.com/1txI8h39w |
| tudorama | tudorama:tantara-1x2 | external | TuDorama 🌐 | https://abyssplayer.com/agTSKpJat |
| tudorama | tudorama:tantara-1x2 | external | TuDorama 🌐 | https://abyssplayer.com/tGcGejouR |
| tudorama | tudorama:tantara-1x3 | external | TuDorama 🌐 | https://abyssplayer.com/d3e81r4T8 |
| tudorama | tudorama:tantara-1x3 | external | TuDorama 🌐 | https://abyssplayer.com/6FyP1j4PU |
| tudorama | tudorama:family-matters-2x1 | external | TuDorama 🌐 | https://abyssplayer.com/8MGvgLLoJ |
| tudorama | tudorama:family-matters-2x2 | external | TuDorama 🌐 | https://abyssplayer.com/8xSxGuHXo |
| tudorama | tudorama:gift-1x1 | external | TuDorama 🌐 | https://abyssplayer.com/Kk71p4pxG |
| tudorama | tudorama:gift-1x2 | external | TuDorama 🌐 | https://abyssplayer.com/nkxcQK9q- |

## bysevepoin (12)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:gift-1x1 | external | Yandispoiler 🌐 | https://bysevepoin.com/e/gpozi37uepuu |
| yandi | yandi:ep:gift-1x1 | external | Yandispoiler 🌐 | https://bysevepoin.com/e/xs0m4emglytr |
| yandi | yandi:ep:gift-1x2 | external | Yandispoiler 🌐 | https://bysevepoin.com/e/4epcll5oz20w |
| yandi | yandi:ep:gift-1x3 | external | Yandispoiler 🌐 | https://bysevepoin.com/e/laup6mr3zk17 |
| yandi | yandi:ep:sacred-jewel-1x1 | external | Yandispoiler 🌐 | https://bysevepoin.com/e/h9pcn6fhdd1x |
| yandi | yandi:ep:sacred-jewel-1x2 | external | Yandispoiler 🌐 | https://bysevepoin.com/e/88p5sbx3ef3x |
| yandi | yandi:ep:sacred-jewel-1x3 | external | Yandispoiler 🌐 | https://bysevepoin.com/e/ae5fdk1pqfvm |
| yandi | yandi:ep:yunchus-vengeance-1x1 | external | Yandispoiler 🌐 | https://bysevepoin.com/e/dy2mvi4pqq4k |
| yandi | yandi:ep:yunchus-vengeance-1x2 | external | Yandispoiler 🌐 | https://bysevepoin.com/e/027xtet9z04g |
| yandi | yandi:ep:yunchus-vengeance-1x3 | external | Yandispoiler 🌐 | https://bysevepoin.com/e/ey8jvym81bhy |
| yandi | yandi:ep:nine-to-six-1x1 | external | Yandispoiler 🌐 | https://bysevepoin.com/e/o5wllcjqlsp0 |
| yandi | yandi:ep:nine-to-six-1x1 | external | Yandispoiler 🌐 | https://bysevepoin.com/e/lmoe379qmn0i |

## localhost → bysevepoin.com (12)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:gift-1x1 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysevepoin.com%2Fe%2Fgpozi37uepuu |
| yandi | yandi:ep:gift-1x1 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysevepoin.com%2Fe%2Fxs0m4emglytr |
| yandi | yandi:ep:gift-1x2 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysevepoin.com%2Fe%2F4epcll5oz20w |
| yandi | yandi:ep:gift-1x3 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysevepoin.com%2Fe%2Flaup6mr3zk17 |
| yandi | yandi:ep:sacred-jewel-1x1 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysevepoin.com%2Fe%2Fh9pcn6fhdd1x |
| yandi | yandi:ep:sacred-jewel-1x2 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysevepoin.com%2Fe%2F88p5sbx3ef3x |
| yandi | yandi:ep:sacred-jewel-1x3 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysevepoin.com%2Fe%2Fae5fdk1pqfvm |
| yandi | yandi:ep:yunchus-vengeance-1x1 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysevepoin.com%2Fe%2Fdy2mvi4pqq4k |
| yandi | yandi:ep:yunchus-vengeance-1x2 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysevepoin.com%2Fe%2F027xtet9z04g |
| yandi | yandi:ep:yunchus-vengeance-1x3 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysevepoin.com%2Fe%2Fey8jvym81bhy |
| yandi | yandi:ep:nine-to-six-1x1 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysevepoin.com%2Fe%2Fo5wllcjqlsp0 |
| yandi | yandi:ep:nine-to-six-1x1 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fbysevepoin.com%2Fe%2Flmoe379qmn0i |

## localhost → voe.sx (12)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dflix | dflix:gravity-of-her-1x1 | hls | Doramasflix HLS | http://localhost:8000/embed?url=https%3A%2F%2Fvoe.sx%2Fe%2Fa52dj3udg2lw |
| dflix | dflix:gravity-of-her-1x3 | hls | Doramasflix HLS | http://localhost:8000/embed?url=https%3A%2F%2Fvoe.sx%2Fe%2F8auiryujqsxt |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fvoe.sx%2Fe%2Fdtt3kuohxtg0 |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x2 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fvoe.sx%2Fe%2Fnw1hxxgyqn7b |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x3 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fvoe.sx%2Fe%2Flnejd07oyxlj |
| dyt | dyt:acaramelados-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fvoe.sx%2Fe%2Fwzjbijhsredy |
| dyt | dyt:acaramelados-latino-1x2 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fvoe.sx%2Fe%2Fdykqtxotznpr |
| dyt | dyt:acaramelados-latino-1x3 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fvoe.sx%2Fe%2Fith0hzdgz5kj |
| dyt | dyt:our-sticky-love-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fvoe.sx%2Fe%2Fv4zndulbmatc |
| dyt | dyt:our-sticky-love-1x2 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fvoe.sx%2Fe%2Fyvymnpj6vjej |
| dyt | dyt:our-sticky-love-1x3 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fvoe.sx%2Fe%2Fe3o3spbzemyt |
| dyt | dyt:nos-vemos-en-la-oficina-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fvoe.sx%2Fe%2Fgkmvisgagvoo |

## morencius (11)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:gift-1x1 | external | Yandispoiler 🌐 | https://morencius.com/embed/4pr0aow3iq8c |
| yandi | yandi:ep:gift-1x1 | external | Yandispoiler 🌐 | https://morencius.com/embed/1dcv2yqbrndy |
| yandi | yandi:ep:gift-1x2 | external | Yandispoiler 🌐 | https://morencius.com/embed/mq1di8j04q9s |
| yandi | yandi:ep:gift-1x3 | external | Yandispoiler 🌐 | https://morencius.com/embed/iafgi25d3ygw |
| yandi | yandi:ep:sacred-jewel-1x1 | external | Yandispoiler 🌐 | https://morencius.com/embed/wyt2kbetwg75 |
| yandi | yandi:ep:sacred-jewel-1x2 | external | Yandispoiler 🌐 | https://morencius.com/embed/bq3t2aq8uwr1 |
| yandi | yandi:ep:yunchus-vengeance-1x1 | external | Yandispoiler 🌐 | https://morencius.com/embed/c0f8aipxst1m |
| yandi | yandi:ep:yunchus-vengeance-1x2 | external | Yandispoiler 🌐 | https://morencius.com/embed/oq4v0vtvgoja |
| yandi | yandi:ep:yunchus-vengeance-1x3 | external | Yandispoiler 🌐 | https://morencius.com/embed/selbi15f9kpa |
| yandi | yandi:ep:nine-to-six-1x1 | external | Yandispoiler 🌐 | https://morencius.com/embed/ccumcdwncm1v |
| yandi | yandi:ep:nine-to-six-1x1 | external | Yandispoiler 🌐 | https://morencius.com/embed/5c2rwr84j2l6 |

## dsvplay (10)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x1 | external | DoramasYT 🌐 | https://dsvplay.com/e/2ybkzl6nrzf9 |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x2 | external | DoramasYT 🌐 | https://dsvplay.com/e/kdn4tfbt5sz2 |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x3 | external | DoramasYT 🌐 | https://dsvplay.com/e/s8usrc4sxttw |
| dyt | dyt:acaramelados-latino-1x1 | external | DoramasYT 🌐 | https://dsvplay.com/e/fblna9ctkvi0 |
| dyt | dyt:acaramelados-latino-1x2 | external | DoramasYT 🌐 | https://dsvplay.com/e/q9s0r71rl59k |
| dyt | dyt:acaramelados-latino-1x3 | external | DoramasYT 🌐 | https://dsvplay.com/e/cpmza0sl6het |
| dyt | dyt:our-sticky-love-1x1 | external | DoramasYT 🌐 | https://dsvplay.com/e/09tqwl6jlo3k |
| dyt | dyt:our-sticky-love-1x2 | external | DoramasYT 🌐 | https://dsvplay.com/e/z4ebcu47wmrb |
| dyt | dyt:our-sticky-love-1x3 | external | DoramasYT 🌐 | https://dsvplay.com/e/t3s18j3el0tx |
| dyt | dyt:nos-vemos-en-la-oficina-latino-1x1 | external | DoramasYT 🌐 | https://dsvplay.com/e/qsaw0ebcx94x |

## localhost → hlscdn.vip (10)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| kclub | kclub:ep:1738:1738:1 | mp4 | KissKH.club MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fhlscdn.vip%2Fmedia%2FtbHmEEBF69.mp4&r=https%3A%2F%2Fkisskh.club%2F |
| kclub | kclub:ep:1738:32268:2 | mp4 | KissKH.club MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fhlscdn.vip%2Fmedia%2Fwr55tNjvAd.mp4&r=https%3A%2F%2Fkisskh.club%2F |
| kclub | kclub:ep:1738:32269:3 | mp4 | KissKH.club MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fhlscdn.vip%2Fmedia%2FzAsUKaym8X.mp4&r=https%3A%2F%2Fkisskh.club%2F |
| kclub | kclub:ep:1601:1601:1 | mp4 | KissKH.club MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fhlscdn.vip%2Fmedia%2FhDiNJsYCN2.mp4&r=https%3A%2F%2Fkisskh.club%2F |
| kclub | kclub:ep:1601:27688:2 | mp4 | KissKH.club MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fhlscdn.vip%2Fmedia%2FJAI4yLZbj3.mp4&r=https%3A%2F%2Fkisskh.club%2F |
| kclub | kclub:ep:1601:27689:3 | mp4 | KissKH.club MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fhlscdn.vip%2Fmedia%2Fe1ZsHWMcQJ.mp4&r=https%3A%2F%2Fkisskh.club%2F |
| kclub | kclub:ep:749:749:1 | mp4 | KissKH.club MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fhlscdn.vip%2Fmedia%2FSai4oKzfT8.mp4&r=https%3A%2F%2Fkisskh.club%2F |
| kclub | kclub:ep:749:14073:2 | mp4 | KissKH.club MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fhlscdn.vip%2Fmedia%2FSMJcvgf42M.mp4&r=https%3A%2F%2Fkisskh.club%2F |
| kclub | kclub:ep:749:14074:3 | mp4 | KissKH.club MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fhlscdn.vip%2Fmedia%2F7QHdBlcSOF.mp4&r=https%3A%2F%2Fkisskh.club%2F |
| kclub | kclub:ep:1665:1665:1 | mp4 | KissKH.club MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fhlscdn.vip%2Fmedia%2FStMkW1WquV.mp4&r=https%3A%2F%2Fkisskh.club%2F |

## localhost → kdmv.zudrama.top (10)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| korg | korg:ep:kiss-me-remember-1x1 | mp4 | KissKH.org MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fkdmv.zudrama.top%2Fv%2FvQYsIrOPS0k3QBOJFATG80CJ.mp4&r=https%3A%2F%2Fkisskh.org%2F |
| korg | korg:ep:i-will-always-save-you-1x1 | mp4 | KissKH.org MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fkdmv.zudrama.top%2Fv%2FgWGduT7SqMi96c2H6RnDHmzS.mp4&r=https%3A%2F%2Fkisskh.org%2F |
| korg | korg:ep:last-note-1x1 | mp4 | KissKH.org MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fkdmv.zudrama.top%2Fv%2FIjfqLFy2X5-j8MnfVfPy80j5.mp4&r=https%3A%2F%2Fkisskh.org%2F |
| korg | korg:ep:last-note-1x2 | mp4 | KissKH.org MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fkdmv.zudrama.top%2Fv%2FSR-PwRQVe6TKadeNGZ82yLy9.mp4&r=https%3A%2F%2Fkisskh.org%2F |
| korg | korg:ep:last-note-1x3 | mp4 | KissKH.org MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fkdmv.zudrama.top%2Fv%2FfAbwN1CnrjQ-6ItsOUI-Ab63.mp4&r=https%3A%2F%2Fkisskh.org%2F |
| korg | korg:ep:hearthunt-1x1 | mp4 | KissKH.org MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fkdmv.zudrama.top%2Fv%2FjAq6uKYXraCNG5rYAt2evMVF.mp4&r=https%3A%2F%2Fkisskh.org%2F |
| korg | korg:ep:hearthunt-1x2 | mp4 | KissKH.org MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fkdmv.zudrama.top%2Fv%2FHILDLYS7oJcuW8S5FbkCSC7x.mp4&r=https%3A%2F%2Fkisskh.org%2F |
| korg | korg:ep:the-guangzhou-age-1x1 | mp4 | KissKH.org MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fkdmv.zudrama.top%2Fv%2FdSAv9mnQyUBmGB5xV2BzD4od.mp4&r=https%3A%2F%2Fkisskh.org%2F |
| korg | korg:ep:the-guangzhou-age-1x2 | mp4 | KissKH.org MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fkdmv.zudrama.top%2Fv%2F-1u7cMnkD-G1Xgrq5V527c4l.mp4&r=https%3A%2F%2Fkisskh.org%2F |
| korg | korg:ep:the-guangzhou-age-1x3 | mp4 | KissKH.org MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fkdmv.zudrama.top%2Fv%2F1AlPcmELEL5Cn9B2w_WaYwyz.mp4&r=https%3A%2F%2Fkisskh.org%2F |

## localhost → luluvdo.com (10)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fluluvdo.com%2Fe%2F42wpvsvjyfe7 |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x2 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fluluvdo.com%2Fe%2Fj4mrbdrzi2zi |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x3 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fluluvdo.com%2Fe%2Fgzhpdmwicy6g |
| dyt | dyt:acaramelados-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fluluvdo.com%2Fe%2Fxowlu0dwzfua |
| dyt | dyt:acaramelados-latino-1x2 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fluluvdo.com%2Fe%2Fx0ghf9p6dd7z |
| dyt | dyt:acaramelados-latino-1x3 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fluluvdo.com%2Fe%2Fk1jrtrc9jal3 |
| dyt | dyt:our-sticky-love-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fluluvdo.com%2Fe%2Fye1veq8i57rs |
| dyt | dyt:our-sticky-love-1x2 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fluluvdo.com%2Fe%2Fzw4c6njula1p |
| dyt | dyt:our-sticky-love-1x3 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fluluvdo.com%2Fe%2Foe2nsqbsz9ev |
| dyt | dyt:nos-vemos-en-la-oficina-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fluluvdo.com%2Fe%2Fmbc8m22qs1hl |

## localhost → mega.nz (10)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmega.nz%2Fembed%2FnlgTQLha%23q4TgiFZ2ZFqPN-pYgXWIs2EvoPWqQesqLZrCaAFdKZQ |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x2 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmega.nz%2Fembed%2FyhBjkToQ%23aoa4qu_0Zhg9_9t8i80dIDY9O_F2QPduHtOSoWM2Vew |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x3 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmega.nz%2Fembed%2FetwgVJwC%23FVa5Ll0YH2eITGaPTfjomzgFHWqyVjiUROb2jCohh24 |
| dyt | dyt:acaramelados-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmega.nz%2Fembed%2FFA1DkKRB%23BR9nQ31evTc_kUqe8X3WzKmd2NussKXKjiRmummlioU |
| dyt | dyt:acaramelados-latino-1x2 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmega.nz%2Fembed%2FMUkShLRB%230HCP7VQACCkPEKwNMkS2cE_4St-KfYEMmSpKYFrZS1U |
| dyt | dyt:acaramelados-latino-1x3 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmega.nz%2Fembed%2FwMsGiRhT%23_48Sqeb2F_p2FSn5jmE5pZj_jENr4br252cLDA3a20c |
| dyt | dyt:our-sticky-love-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmega.nz%2Fembed%2FdmwHSZbD%23ioQWHKAbPNd49N02qDlEkqrcCFkIdMAuFDrT-KmxQGY |
| dyt | dyt:our-sticky-love-1x2 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmega.nz%2Fembed%2Fkz41CQpJ%23RuCeBRJVkaPer5fvq3l3YLJ6-e1rJMh_JqjQONlrgM0 |
| dyt | dyt:our-sticky-love-1x3 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmega.nz%2Fembed%2FczpwjbyR%233SwHqXc2ozOa8IVNvQOqkLOI1zw5AYtlSJrnK0utUZw |
| dyt | dyt:nos-vemos-en-la-oficina-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmega.nz%2Fembed%2FfGQQXCYZ%23fsjHbBuq389_K0RHXkInQQzn3YSvQRj0cBsGxmcntfc |

## localhost → mixdrop.top (10)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmixdrop.top%2Fe%2Fl76k9qm7tpxrkn |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x2 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmixdrop.top%2Fe%2Fxwon9q8wiovo9 |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x3 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmixdrop.top%2Fe%2F7krljpeksd1z8og |
| dyt | dyt:acaramelados-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmixdrop.top%2Fe%2Fq1lqdo37b6exkx |
| dyt | dyt:acaramelados-latino-1x2 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmixdrop.top%2Fe%2Fnl04no7xi8zvoe |
| dyt | dyt:acaramelados-latino-1x3 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmixdrop.top%2Fe%2F1nv8o3opa9ovp6 |
| dyt | dyt:our-sticky-love-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmixdrop.top%2Fe%2Fr6wo4m0vur7z9r |
| dyt | dyt:our-sticky-love-1x2 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmixdrop.top%2Fe%2Fgjnqx6neuwwmo73 |
| dyt | dyt:our-sticky-love-1x3 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmixdrop.top%2Fe%2Fnl0orjwzajwrwl |
| dyt | dyt:nos-vemos-en-la-oficina-latino-1x1 | hls | DoramasYT HLS | http://localhost:8000/embed?url=https%3A%2F%2Fmixdrop.top%2Fe%2F9wnnkvgwcq9m0k |

## luluvdo (10)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x1 | external | DoramasYT 🌐 | https://luluvdo.com/e/42wpvsvjyfe7 |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x2 | external | DoramasYT 🌐 | https://luluvdo.com/e/j4mrbdrzi2zi |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x3 | external | DoramasYT 🌐 | https://luluvdo.com/e/gzhpdmwicy6g |
| dyt | dyt:acaramelados-latino-1x1 | external | DoramasYT 🌐 | https://luluvdo.com/e/xowlu0dwzfua |
| dyt | dyt:acaramelados-latino-1x2 | external | DoramasYT 🌐 | https://luluvdo.com/e/x0ghf9p6dd7z |
| dyt | dyt:acaramelados-latino-1x3 | external | DoramasYT 🌐 | https://luluvdo.com/e/k1jrtrc9jal3 |
| dyt | dyt:our-sticky-love-1x1 | external | DoramasYT 🌐 | https://luluvdo.com/e/ye1veq8i57rs |
| dyt | dyt:our-sticky-love-1x2 | external | DoramasYT 🌐 | https://luluvdo.com/e/zw4c6njula1p |
| dyt | dyt:our-sticky-love-1x3 | external | DoramasYT 🌐 | https://luluvdo.com/e/oe2nsqbsz9ev |
| dyt | dyt:nos-vemos-en-la-oficina-latino-1x1 | external | DoramasYT 🌐 | https://luluvdo.com/e/mbc8m22qs1hl |

## mega (10)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x1 | external | DoramasYT 🌐 | https://mega.nz/embed/nlgTQLha#q4TgiFZ2ZFqPN-pYgXWIs2EvoPWqQesqLZrCaAFdKZQ |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x2 | external | DoramasYT 🌐 | https://mega.nz/embed/yhBjkToQ#aoa4qu_0Zhg9_9t8i80dIDY9O_F2QPduHtOSoWM2Vew |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x3 | external | DoramasYT 🌐 | https://mega.nz/embed/etwgVJwC#FVa5Ll0YH2eITGaPTfjomzgFHWqyVjiUROb2jCohh24 |
| dyt | dyt:acaramelados-latino-1x1 | external | DoramasYT 🌐 | https://mega.nz/embed/FA1DkKRB#BR9nQ31evTc_kUqe8X3WzKmd2NussKXKjiRmummlioU |
| dyt | dyt:acaramelados-latino-1x2 | external | DoramasYT 🌐 | https://mega.nz/embed/MUkShLRB#0HCP7VQACCkPEKwNMkS2cE_4St-KfYEMmSpKYFrZS1U |
| dyt | dyt:acaramelados-latino-1x3 | external | DoramasYT 🌐 | https://mega.nz/embed/wMsGiRhT#_48Sqeb2F_p2FSn5jmE5pZj_jENr4br252cLDA3a20c |
| dyt | dyt:our-sticky-love-1x1 | external | DoramasYT 🌐 | https://mega.nz/embed/dmwHSZbD#ioQWHKAbPNd49N02qDlEkqrcCFkIdMAuFDrT-KmxQGY |
| dyt | dyt:our-sticky-love-1x2 | external | DoramasYT 🌐 | https://mega.nz/embed/kz41CQpJ#RuCeBRJVkaPer5fvq3l3YLJ6-e1rJMh_JqjQONlrgM0 |
| dyt | dyt:our-sticky-love-1x3 | external | DoramasYT 🌐 | https://mega.nz/embed/czpwjbyR#3SwHqXc2ozOa8IVNvQOqkLOI1zw5AYtlSJrnK0utUZw |
| dyt | dyt:nos-vemos-en-la-oficina-latino-1x1 | external | DoramasYT 🌐 | https://mega.nz/embed/fGQQXCYZ#fsjHbBuq389_K0RHXkInQQzn3YSvQRj0cBsGxmcntfc |

## mixdrop (10)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x1 | external | DoramasYT 🌐 | https://mixdrop.top/e/l76k9qm7tpxrkn |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x2 | external | DoramasYT 🌐 | https://mixdrop.top/e/xwon9q8wiovo9 |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x3 | external | DoramasYT 🌐 | https://mixdrop.top/e/7krljpeksd1z8og |
| dyt | dyt:acaramelados-latino-1x1 | external | DoramasYT 🌐 | https://mixdrop.top/e/q1lqdo37b6exkx |
| dyt | dyt:acaramelados-latino-1x2 | external | DoramasYT 🌐 | https://mixdrop.top/e/nl04no7xi8zvoe |
| dyt | dyt:acaramelados-latino-1x3 | external | DoramasYT 🌐 | https://mixdrop.top/e/1nv8o3opa9ovp6 |
| dyt | dyt:our-sticky-love-1x1 | external | DoramasYT 🌐 | https://mixdrop.top/e/r6wo4m0vur7z9r |
| dyt | dyt:our-sticky-love-1x2 | external | DoramasYT 🌐 | https://mixdrop.top/e/gjnqx6neuwwmo73 |
| dyt | dyt:our-sticky-love-1x3 | external | DoramasYT 🌐 | https://mixdrop.top/e/nl0orjwzajwrwl |
| dyt | dyt:nos-vemos-en-la-oficina-latino-1x1 | external | DoramasYT 🌐 | https://mixdrop.top/e/9wnnkvgwcq9m0k |

## mp4upload (10)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x1 | external | DoramasYT 🌐 | https://www.mp4upload.com/embed-cbh8u27k4s2q.html |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x2 | external | DoramasYT 🌐 | https://www.mp4upload.com/embed-j6nqo27gbf4m.html |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x3 | external | DoramasYT 🌐 | https://www.mp4upload.com/embed-rd1qb38ikh8r.html |
| dyt | dyt:acaramelados-latino-1x1 | external | DoramasYT 🌐 | https://www.mp4upload.com/embed-1a6wf8ei7mn8.html |
| dyt | dyt:acaramelados-latino-1x2 | external | DoramasYT 🌐 | https://www.mp4upload.com/embed-undef.html |
| dyt | dyt:acaramelados-latino-1x3 | external | DoramasYT 🌐 | https://www.mp4upload.com/embed-undef.html |
| dyt | dyt:our-sticky-love-1x1 | external | DoramasYT 🌐 | https://www.mp4upload.com/embed-z65uhtzusch0.html |
| dyt | dyt:our-sticky-love-1x2 | external | DoramasYT 🌐 | https://www.mp4upload.com/embed-undef.html |
| dyt | dyt:our-sticky-love-1x3 | external | DoramasYT 🌐 | https://www.mp4upload.com/embed-undef.html |
| dyt | dyt:nos-vemos-en-la-oficina-latino-1x1 | external | DoramasYT 🌐 | https://www.mp4upload.com/embed-undef.html |

## player (10)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:gift-1x1 | external | Yandispoiler 🌐 | https://player.abyssplayer.com/Mf_lOfe8J |
| yandi | yandi:ep:gift-1x1 | external | Yandispoiler 🌐 | https://player.abyssplayer.com/9SpJHWPQh |
| yandi | yandi:ep:gift-1x2 | external | Yandispoiler 🌐 | https://player.abyssplayer.com/RIWq7aVnm |
| yandi | yandi:ep:gift-1x3 | external | Yandispoiler 🌐 | https://player.abyssplayer.com/cgAVggnSN |
| yandi | yandi:ep:sacred-jewel-1x1 | external | Yandispoiler 🌐 | https://player.abyssplayer.com/SnPtDIOjn |
| yandi | yandi:ep:sacred-jewel-1x2 | external | Yandispoiler 🌐 | https://player.abyssplayer.com/k-F76cKM1 |
| yandi | yandi:ep:nine-to-six-1x1 | external | Yandispoiler 🌐 | https://player.abyssplayer.com/qySwP4los |
| yandi | yandi:ep:nine-to-six-1x1 | external | Yandispoiler 🌐 | https://player.abyssplayer.com/dB5G_qbRJ |
| yandi | yandi:ep:nine-to-six-1x1 | external | Yandispoiler 🌐 | https://player.abyssplayer.com/sAa71CJMf |
| yandi | yandi:ep:nine-to-six-1x1 | external | Yandispoiler 🌐 | https://player.abyssplayer.com/8r2holvqf |

## savefiles (10)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x1 | external | DoramasYT 🌐 | https://savefiles.com/embed-atkkkowhnigf.html |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x2 | external | DoramasYT 🌐 | https://savefiles.com/embed-gdpl7okruyr7.html |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x3 | external | DoramasYT 🌐 | https://savefiles.com/embed-or6hszry2f5f.html |
| dyt | dyt:acaramelados-latino-1x1 | external | DoramasYT 🌐 | https://savefiles.com/embed-6eyxdq5ngjmg.html |
| dyt | dyt:acaramelados-latino-1x2 | external | DoramasYT 🌐 | https://savefiles.com/embed-r984iycf1nzh.html |
| dyt | dyt:acaramelados-latino-1x3 | external | DoramasYT 🌐 | https://savefiles.com/embed-d5h7kstalfqp.html |
| dyt | dyt:our-sticky-love-1x1 | external | DoramasYT 🌐 | https://savefiles.com/embed-vzkekeban7ny.html |
| dyt | dyt:our-sticky-love-1x2 | external | DoramasYT 🌐 | https://savefiles.com/embed-sg8rvcydomle.html |
| dyt | dyt:our-sticky-love-1x3 | external | DoramasYT 🌐 | https://savefiles.com/embed-q5ez5cxvwvit.html |
| dyt | dyt:nos-vemos-en-la-oficina-latino-1x1 | external | DoramasYT 🌐 | https://savefiles.com/embed-higji6korfye.html |

## OneTouch (9)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| onetouch | onetouch:ep:556560-our-sticky-love-2026:1 | hls | OneTouch (loklok) | https://aapanel.devcorp.me/assets/43ad0976-1434-56a8-a290-9e4819a7be8b.m3u8 |
| onetouch | onetouch:ep:556560-our-sticky-love-2026:2 | hls | OneTouch (loklok) | https://aapanel.devcorp.me/assets/4f23530b-3f84-54e1-b4f4-65ecdd665331.m3u8 |
| onetouch | onetouch:ep:556560-our-sticky-love-2026:3 | hls | OneTouch (loklok) | https://aapanel.devcorp.me/assets/ed379ce1-af01-5a0a-9053-5ee449a87de7.m3u8 |
| onetouch | onetouch:ep:884928-the-road-to-splendor-2026:1 | hls | OneTouch (loklok) | https://aapanel.devcorp.me/assets/30a949e4-9b31-5f08-80bf-ededf0adf259.m3u8 |
| onetouch | onetouch:ep:884928-the-road-to-splendor-2026:2 | hls | OneTouch (loklok) | https://aapanel.devcorp.me/assets/6d532ec6-43e1-5c4f-aad3-8a4ccb2bd8df.m3u8 |
| onetouch | onetouch:ep:884928-the-road-to-splendor-2026:3 | hls | OneTouch (loklok) | https://aapanel.devcorp.me/assets/071f092f-1367-5810-8c78-15e3ca253b12.m3u8 |
| onetouch | onetouch:ep:647968-mystic-nine-2026:1 | hls | OneTouch (loklok) | https://aapanel.devcorp.me/assets/5b1bd00a-b615-5c5f-816f-7c71157983b4.m3u8 |
| onetouch | onetouch:ep:647968-mystic-nine-2026:2 | hls | OneTouch (loklok) | https://aapanel.devcorp.me/assets/2e1e20f7-b900-5782-b6f9-083d84655253.m3u8 |
| onetouch | onetouch:ep:933617-after-moving-seats-the-boy-behind-me-has-a-crush-on-me-2026:1 | hls | OneTouch (moviebox) | https://aapanel.devcorp.me/assets/bea72644-db01-5012-86fd-9dd66679c071.m3u8 |

## bysekoze (8)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x1 | external | DoramasYT 🌐 | https://bysekoze.com/e/jggj6i4f5l2d/ |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x2 | external | DoramasYT 🌐 | https://bysekoze.com/e/qinwm4zvqx75/ |
| dyt | dyt:whats-wrong-with-secretary-kim-latino-1x3 | external | DoramasYT 🌐 | https://bysekoze.com/e/0icr4z5dqcl0/ |
| dyt | dyt:acaramelados-latino-1x1 | external | DoramasYT 🌐 | https://bysekoze.com/e/txjn52aiyjb6/ |
| dyt | dyt:acaramelados-latino-1x2 | external | DoramasYT 🌐 | https://bysekoze.com/e/2koq0w70ea1g/ |
| dyt | dyt:acaramelados-latino-1x3 | external | DoramasYT 🌐 | https://bysekoze.com/e/9edyboi5pj5v/ |
| dyt | dyt:our-sticky-love-1x1 | external | DoramasYT 🌐 | https://bysekoze.com/e/gkrms9sjt7rn/ |
| dyt | dyt:nos-vemos-en-la-oficina-latino-1x1 | external | DoramasYT 🌐 | https://bysekoze.com/e/mq2hwj8h0vqd/ |

## dwish (6)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| kisskh | kisskh:ep:289 | external | KissKH 🌐 | https://dwish.pro/e/bdocvufbxpln?caption_1=https://sub.streamcool.pro&sub_1=English |
| kisskh | kisskh:ep:288 | external | KissKH 🌐 | https://dwish.pro/e/xrt56ok4n0ip?caption_1=https://sub.streamcool.pro&sub_1=English |
| kisskh | kisskh:ep:287 | external | KissKH 🌐 | https://dwish.pro/e/12z3uwficqz9?caption_1=https://sub.streamcool.pro&sub_1=English |
| kisskh | kisskh:ep:307 | external | KissKH 🌐 | https://dwish.pro/e/rzc85a58yfv9?caption_1=https://sub.streamcool.pro&sub_1=English |
| kisskh | kisskh:ep:33165 | external | KissKH 🌐 | https://dwish.pro/e/ej9u5bqktzpr?caption_1=https://sub.streamcool.pro&sub_1=English |
| kisskh | kisskh:ep:33164 | external | KissKH 🌐 | https://dwish.pro/e/htl9nlvohpoz?caption_1=https://sub.streamcool.pro&sub_1=English |

## KissKH (6)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| kisskh | kisskh:ep:289 | mp4 | KissKH MP4 | https://1aa6639e591a22249696dea8098a8110.eu.r2.cloudflarestorage.com/hls03/25/Backstreet-Rookie.2020.Ep1.mp4?X-Amz-Expires=604800&X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=2b6b65e2633fed3b0820d9d0eea053e0%2F20261223%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20261223T054136Z&X-Amz-SignedHeaders=host&X-Amz-Signature=4cbab0de4d96ff9b6ae93732e4b3cba1a7e533dc2391491399d24b902322f5d3 |
| kisskh | kisskh:ep:288 | mp4 | KissKH MP4 | https://1aa6639e591a22249696dea8098a8110.eu.r2.cloudflarestorage.com/hls03/25/Backstreet-Rookie.2020.Ep2.mp4?X-Amz-Expires=604800&X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=2b6b65e2633fed3b0820d9d0eea053e0%2F20261223%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20261223T061456Z&X-Amz-SignedHeaders=host&X-Amz-Signature=d0e76d116d512be2422cc53a6ceea2db2e524796401bcd90a23d8a0f9e51f1ae |
| kisskh | kisskh:ep:287 | mp4 | KissKH MP4 | https://1aa6639e591a22249696dea8098a8110.eu.r2.cloudflarestorage.com/hls03/25/Backstreet-Rookie.2020.Ep3.mp4?X-Amz-Expires=604800&X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=2b6b65e2633fed3b0820d9d0eea053e0%2F20261223%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20261223T065954Z&X-Amz-SignedHeaders=host&X-Amz-Signature=2a5ef077cbda2f2f7a23265b19d9f92fe936545d3fe08ae750946fe5c618861b |
| kisskh | kisskh:ep:307 | mp4 | KissKH MP4 | https://1aa6639e591a22249696dea8098a8110.eu.r2.cloudflarestorage.com/hls03/27/The-Bride-of-Habaek.2017.Ep1.mp4?X-Amz-Expires=604800&X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=2b6b65e2633fed3b0820d9d0eea053e0%2F20261223%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20261223T063838Z&X-Amz-SignedHeaders=host&X-Amz-Signature=61fcb4479617aaec21e2d90e749ff93477c212b2d025cbb6e4dd0c26204661e2 |
| kisskh | kisskh:ep:33165 | mp4 | KissKH MP4 | https://1aa6639e591a22249696dea8098a8110.eu.r2.cloudflarestorage.com/hls03/27/The-Bride-of-Habaek.2017.Ep2.mp4?X-Amz-Expires=604800&X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=2b6b65e2633fed3b0820d9d0eea053e0%2F20261223%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20261223T104525Z&X-Amz-SignedHeaders=host&X-Amz-Signature=455ae28ff4df524826a9695b8b82dc5da59e4725fe3680f9274b97a63f2e5226 |
| kisskh | kisskh:ep:33164 | mp4 | KissKH MP4 | https://1aa6639e591a22249696dea8098a8110.eu.r2.cloudflarestorage.com/hls03/27/The-Bride-of-Habaek.2017.Ep3.mp4?X-Amz-Expires=604800&X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=2b6b65e2633fed3b0820d9d0eea053e0%2F20261223%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20261223T100823Z&X-Amz-SignedHeaders=host&X-Amz-Signature=403fc24cc44fe017aafcb734271b0edf006b2b1bcad0a646464a0f22eb2d1238 |

## localhost → dwish.pro (6)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| kisskh | kisskh:ep:289 | hls | KissKH HLS | http://localhost:8000/embed?url=https%3A%2F%2Fdwish.pro%2Fe%2Fbdocvufbxpln%3Fcaption_1%3Dhttps%3A%2F%2Fsub.streamcool.pro%26sub_1%3DEnglish |
| kisskh | kisskh:ep:288 | hls | KissKH HLS | http://localhost:8000/embed?url=https%3A%2F%2Fdwish.pro%2Fe%2Fxrt56ok4n0ip%3Fcaption_1%3Dhttps%3A%2F%2Fsub.streamcool.pro%26sub_1%3DEnglish |
| kisskh | kisskh:ep:287 | hls | KissKH HLS | http://localhost:8000/embed?url=https%3A%2F%2Fdwish.pro%2Fe%2F12z3uwficqz9%3Fcaption_1%3Dhttps%3A%2F%2Fsub.streamcool.pro%26sub_1%3DEnglish |
| kisskh | kisskh:ep:307 | hls | KissKH HLS | http://localhost:8000/embed?url=https%3A%2F%2Fdwish.pro%2Fe%2Frzc85a58yfv9%3Fcaption_1%3Dhttps%3A%2F%2Fsub.streamcool.pro%26sub_1%3DEnglish |
| kisskh | kisskh:ep:33165 | hls | KissKH HLS | http://localhost:8000/embed?url=https%3A%2F%2Fdwish.pro%2Fe%2Fej9u5bqktzpr%3Fcaption_1%3Dhttps%3A%2F%2Fsub.streamcool.pro%26sub_1%3DEnglish |
| kisskh | kisskh:ep:33164 | hls | KissKH HLS | http://localhost:8000/embed?url=https%3A%2F%2Fdwish.pro%2Fe%2Fhtl9nlvohpoz%3Fcaption_1%3Dhttps%3A%2F%2Fsub.streamcool.pro%26sub_1%3DEnglish |

## localhost → ok.ru (6)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| pandrama | pandrama:4662:ep:161507 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fok.ru%2Fvideoembed%2F17734789697829 |
| pandrama | pandrama:4662:ep:161507 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fok.ru%2Fvideoembed%2F17209406065218 |
| pandrama | pandrama:4662:ep:161548 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fok.ru%2Fvideoembed%2F17734790877477 |
| pandrama | pandrama:4662:ep:161548 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fok.ru%2Fvideoembed%2F17222701615682 |
| pandrama | pandrama:4662:ep:161569 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fok.ru%2Fvideoembed%2F17087767513636 |
| pandrama | pandrama:4662:ep:161569 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fok.ru%2Fvideoembed%2F17305162287682 |

## localhost → player.abyssplayer.com (6)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| pandrama | pandrama:4797:ep:173135 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fplayer.abyssplayer.com%2FPkQ6r7DCo |
| pandrama | pandrama:4797:ep:173135 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fplayer.abyssplayer.com%2FZS4RgtReZ |
| pandrama | pandrama:4797:ep:173222 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fplayer.abyssplayer.com%2F9HsDz6l9U |
| pandrama | pandrama:4797:ep:173222 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fplayer.abyssplayer.com%2F4lhKiMrCb |
| pandrama | pandrama:4797:ep:175406 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fplayer.abyssplayer.com%2Ftm1VQV0GY |
| pandrama | pandrama:4797:ep:175406 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fplayer.abyssplayer.com%2F3ojCyMPr5 |

## localhost → primeload.co (6)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dflix | dflix:gravity-of-her-1x1 | hls | Doramasflix HLS | http://localhost:8000/embed?url=https%3A%2F%2Fprimeload.co%2Fembed%2FLR9IOVidKfcE |
| dflix | dflix:gravity-of-her-1x2 | hls | Doramasflix HLS | http://localhost:8000/embed?url=https%3A%2F%2Fprimeload.co%2Fembed%2FmgCVmh72QhJK |
| dflix | dflix:gravity-of-her-1x3 | hls | Doramasflix HLS | http://localhost:8000/embed?url=https%3A%2F%2Fprimeload.co%2Fembed%2FQKtg53aYLI0l |
| dflix | dflix:my-boss-i-love-you-1x1 | hls | Doramasflix HLS | http://localhost:8000/embed?url=https%3A%2F%2Fprimeload.co%2Fembed%2FXRGTN86h733v |
| dflix | dflix:my-boss-i-love-you-1x2 | hls | Doramasflix HLS | http://localhost:8000/embed?url=https%3A%2F%2Fprimeload.co%2Fembed%2FFFDez2WLiQe9 |
| dflix | dflix:hearthunt-1x1 | hls | Doramasflix HLS | http://localhost:8000/embed?url=https%3A%2F%2Fprimeload.co%2Fembed%2FN4cBlAzxwfS1 |

## localhost → streamtape.com (6)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:gift-1x3 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fstreamtape.com%2Fe%2FBbKoG7B4PYUy0xW |
| dflix | dflix:my-boss-i-love-you-1x1 | hls | Doramasflix HLS | http://localhost:8000/embed?url=https%3A%2F%2Fstreamtape.com%2Fe%2FJqbAoQG6b2HjxQ8 |
| dflix | dflix:my-boss-i-love-you-1x2 | hls | Doramasflix HLS | http://localhost:8000/embed?url=https%3A%2F%2Fstreamtape.com%2Fe%2FXrjQj7bZO7UDpD4 |
| dsub | dsub:2026/10/el-escandalo-capitulo-01 | hls | DoramaSub HLS | http://localhost:8000/embed?url=https%3A%2F%2Fstreamtape.com%2Fe%2FklBa9Xeew1FP6X |
| dsub | dsub:2026/10/el-escandalo-capitulo-02 | hls | DoramaSub HLS | http://localhost:8000/embed?url=https%3A%2F%2Fstreamtape.com%2Fe%2Fp4wzd7GJZ6IrkKX |
| dsub | dsub:2026/10/el-escandalo-capitulo-03 | hls | DoramaSub HLS | http://localhost:8000/embed?url=https%3A%2F%2Fstreamtape.com%2Fe%2Fa0MbX4kavAtxkel |

## primeload (6)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dflix | dflix:gravity-of-her-1x1 | external | Doramasflix 🌐 | https://primeload.co/embed/LR9IOVidKfcE |
| dflix | dflix:gravity-of-her-1x2 | external | Doramasflix 🌐 | https://primeload.co/embed/mgCVmh72QhJK |
| dflix | dflix:gravity-of-her-1x3 | external | Doramasflix 🌐 | https://primeload.co/embed/QKtg53aYLI0l |
| dflix | dflix:my-boss-i-love-you-1x1 | external | Doramasflix 🌐 | https://primeload.co/embed/XRGTN86h733v |
| dflix | dflix:my-boss-i-love-you-1x2 | external | Doramasflix 🌐 | https://primeload.co/embed/FFDez2WLiQe9 |
| dflix | dflix:hearthunt-1x1 | external | Doramasflix 🌐 | https://primeload.co/embed/N4cBlAzxwfS1 |

## localhost → minochinos.com (5)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| tudorama | tudorama:signal-2x1 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fminochinos.com%2Fembed%2Fpu0hrd84566t |
| tudorama | tudorama:signal-2x3 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fminochinos.com%2Fembed%2Frrsldk3njepy |
| tudorama | tudorama:family-matters-2x1 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fminochinos.com%2Fembed%2Fyqoa3s9zlbza |
| tudorama | tudorama:family-matters-2x2 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fminochinos.com%2Fembed%2Fk0u7dtavhgo9 |
| tudorama | tudorama:gift-1x2 | hls | TuDorama HLS | http://localhost:8000/embed?url=https%3A%2F%2Fminochinos.com%2Fembed%2Fwtah2qr5673p |

## minochinos (5)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| tudorama | tudorama:signal-2x1 | external | TuDorama 🌐 | https://minochinos.com/embed/pu0hrd84566t |
| tudorama | tudorama:signal-2x3 | external | TuDorama 🌐 | https://minochinos.com/embed/rrsldk3njepy |
| tudorama | tudorama:family-matters-2x1 | external | TuDorama 🌐 | https://minochinos.com/embed/yqoa3s9zlbza |
| tudorama | tudorama:family-matters-2x2 | external | TuDorama 🌐 | https://minochinos.com/embed/k0u7dtavhgo9 |
| tudorama | tudorama:gift-1x2 | external | TuDorama 🌐 | https://minochinos.com/embed/wtah2qr5673p |

## localhost → dzen.ru (4)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| pandrama | pandrama:4662:ep:161507 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fdzen.ru%2Fembed%2FoOUZ73_kOAAA |
| pandrama | pandrama:4662:ep:161548 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fdzen.ru%2Fembed%2FoOUaF5vkOAAA |
| pandrama | pandrama:4662:ep:161569 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fdzen.ru%2Fembed%2FoOUauPwQPAAA |
| pandrama | pandrama:4636:ep:157572 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fdzen.ru%2Fembed%2FoOUaCdzIPAAA |

## localhost → play.d.tube (4)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| pandrama | pandrama:4662:ep:161507 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fplay.d.tube%2F%3Fv%3DLzdwyXVUoXJtnK1U1pfkvu |
| pandrama | pandrama:4662:ep:161548 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fplay.d.tube%2F%3Fv%3DKqCoAvaNk2FeytcoX7Aamh |
| pandrama | pandrama:4662:ep:161569 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fplay.d.tube%2F%3Fv%3D5FSoo7c7NijHbzS6pkeq2s |
| pandrama | pandrama:4636:ep:157572 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fplay.d.tube%2F%3Fv%3DMpY4MX7VMtFzmokLJaLCnY |

## hgcloud (3)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dsub | dsub:2026/10/el-escandalo-capitulo-01 | external | DoramaSub 🌐 | https://hgcloud.to/e/gah1tx5myat0 |
| dsub | dsub:2026/10/el-escandalo-capitulo-02 | external | DoramaSub 🌐 | https://hgcloud.to/e/9z3ezq5uuq0v |
| dsub | dsub:2026/10/el-escandalo-capitulo-03 | external | DoramaSub 🌐 | https://hgcloud.to/e/szzcqa695pfv |

## localhost → hgcloud.to (3)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dsub | dsub:2026/10/el-escandalo-capitulo-01 | hls | DoramaSub HLS | http://localhost:8000/embed?url=https%3A%2F%2Fhgcloud.to%2Fe%2Fgah1tx5myat0 |
| dsub | dsub:2026/10/el-escandalo-capitulo-02 | hls | DoramaSub HLS | http://localhost:8000/embed?url=https%3A%2F%2Fhgcloud.to%2Fe%2F9z3ezq5uuq0v |
| dsub | dsub:2026/10/el-escandalo-capitulo-03 | hls | DoramaSub HLS | http://localhost:8000/embed?url=https%3A%2F%2Fhgcloud.to%2Fe%2Fszzcqa695pfv |

## localhost → vkvideo.ru (3)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| pandrama | pandrama:4662:ep:161507 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvkvideo.ru%2Fvideo_ext.php%3Foid%3D-242335818%26id%3D456239022 |
| pandrama | pandrama:4662:ep:161548 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvkvideo.ru%2Fvideo_ext.php%3Foid%3D-242335818%26id%3D456239032 |
| pandrama | pandrama:4662:ep:161569 | mp4 | Pandrama | http://localhost:8000/embed?url=https%3A%2F%2Fvkvideo.ru%2Fvideo_ext.php%3Foid%3D-242335818%26id%3D456239084 |

## sendvid (3)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dsub | dsub:2026/10/el-escandalo-capitulo-01 | external | DoramaSub 🌐 | https://sendvid.com/o39lnmcf |
| dsub | dsub:2026/10/el-escandalo-capitulo-02 | external | DoramaSub 🌐 | https://sendvid.com/uv0ugz8k |
| dsub | dsub:2026/10/el-escandalo-capitulo-03 | external | DoramaSub 🌐 | https://sendvid.com/trrjoepj |

## callistanise (2)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dflix | dflix:gravity-of-her-1x1 | external | Doramasflix 🌐 | https://callistanise.com/embed/xv4i2tnevpkq |
| dflix | dflix:gravity-of-her-1x2 | external | Doramasflix 🌐 | https://callistanise.com/embed/wjo8gicaenn2 |

## ghbrisk (2)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dflix | dflix:my-boss-i-love-you-1x2 | external | Doramasflix 🌐 | https://ghbrisk.com/e/79h9329597i8 |
| dflix | dflix:hearthunt-1x1 | external | Doramasflix 🌐 | https://ghbrisk.com/e/4095ha54eru2 |

## localhost → callistanise.com (2)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dflix | dflix:gravity-of-her-1x1 | hls | Doramasflix HLS | http://localhost:8000/embed?url=https%3A%2F%2Fcallistanise.com%2Fembed%2Fxv4i2tnevpkq |
| dflix | dflix:gravity-of-her-1x2 | hls | Doramasflix HLS | http://localhost:8000/embed?url=https%3A%2F%2Fcallistanise.com%2Fembed%2Fwjo8gicaenn2 |

## localhost → ghbrisk.com (2)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dflix | dflix:my-boss-i-love-you-1x2 | hls | Doramasflix HLS | http://localhost:8000/embed?url=https%3A%2F%2Fghbrisk.com%2Fe%2F79h9329597i8 |
| dflix | dflix:hearthunt-1x1 | hls | Doramasflix HLS | http://localhost:8000/embed?url=https%3A%2F%2Fghbrisk.com%2Fe%2F4095ha54eru2 |

## localhost → ty1053vs.cloudatacdn.com (2)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:sacred-jewel-1x2 | mp4 | Yandispoiler MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fty1053vs.cloudatacdn.com%2Fu5kjzvz6qdp3sdgge7eimmyhdqyqjky7dyuqitkhmwe56ulknv4qohu5tp6a%2Fepi4mnjzew~r2SGLZsy04%3Ftoken%3D63erxkv1pwmd5klsfg8bjurp%26expiry%3D1798067124665&r=https%3A%2F%2Fplaymogo.com |
| yandi | yandi:ep:nine-to-six-1x1 | mp4 | Yandispoiler MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fty1053vs.cloudatacdn.com%2Fu5kjxzy4npp3sdgge7xyaoqqds6ygifj6mn2e4446226qaloj277xyqkfu5a%2Fi9dvd88hmn~2BbHz3REiV%3Ftoken%3Dx6ptr5uhp6lmntfhzr7h1a8y%26expiry%3D1798067125813&r=https%3A%2F%2Fplaymogo.com |

## vk (2)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:gift-1x3 | external | Yandispoiler 🌐 | https://vk.ru/video_ext.php?oid=200001379026&amp;id=456239039 |
| yandi | yandi:ep:sacred-jewel-1x3 | external | Yandispoiler 🌐 | https://vk.ru/video_ext.php?oid=200001379026&amp;id=456239047 |

## aapanel.devcorp.me (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| onetouch | onetouch:ep:647968-mystic-nine-2026:3 | hls | OneTouch DASH (moviebox) | https://aapanel.devcorp.me/assets/57cfceb6-1aee-5bfd-a2e3-fd069781f9e9.mpd |

## embedorigin (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:gift-1x3 | external | Yandispoiler 🌐 | https://embedorigin.cc/e/bk49qt0ie6f4 |

## localhost → dc571so.cloudatacdn.com (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:sacred-jewel-1x1 | mp4 | Yandispoiler MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fdc571so.cloudatacdn.com%2Fu5kj3k7xrpp3sdgge6fimiqciwgwbtjeli3kwj5buwmufeas4ayqxyfml7gq%2Flzvcj5aap0~MSaDSW7xH4%3Ftoken%3Dz2n3uhzqqzi287osyt5rj7vc%26expiry%3D1798067124550&r=https%3A%2F%2Fplaymogo.com |

## localhost → de570ml.cloudatacdn.com (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:nine-to-six-1x1 | mp4 | Yandispoiler MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fde570ml.cloudatacdn.com%2Fu5kjr5ienpp3sdgge7wianimjljsgra2kwif7wwlqposjwnailmtd5dhkl6q%2F8reo4bfebq~CKzCgL7RPq%3Ftoken%3Duf4sh5b0akrobqif37cq5boh%26expiry%3D1798067125837&r=https%3A%2F%2Fplaymogo.com |

## localhost → e327l.cloudatacdn.com (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dflix | dflix:gravity-of-her-1x2 | mp4 | Doramasflix MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fe327l.cloudatacdn.com%2Fu5kj7x47xxp3sdgge4tiwpizdr2hlbs7d4uz2wwvqlauddfl4qt2qe3nawwa%2Fi4689lpurh~UimS1su8Q5%3Ftoken%3Doa37wczaz0hs47rwbxb1ukxn%26expiry%3D1798067123029&r=https%3A%2F%2Fdo7go.com |

## localhost → ek949jg.cloudatacdn.com (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:gift-1x1 | mp4 | Yandispoiler MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fek949jg.cloudatacdn.com%2Fu5kjvk5nrlp3sdgge6aymokaklp5dvsnsvtxlpajwek2ynlvj3aes5icn36a%2Fqcuxcrdawo~jjxRL6vkGn%3Ftoken%3D1tgfm3ep5t63lw35fnn3y8pd%26expiry%3D1798067124054&r=https%3A%2F%2Fplaymogo.com |

## localhost → embedorigin.cc (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:gift-1x3 | hls | Yandispoiler HLS | http://localhost:8000/embed?url=https%3A%2F%2Fembedorigin.cc%2Fe%2Fbk49qt0ie6f4 |

## localhost → hls11.cdnvideo11.shop (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| kisskh | kisskh:ep:328 | hls | KissKH HLS | http://localhost:8000/hls?u=https%3A%2F%2Fhls11.cdnvideo11.shop%2Fhls11%2F38b5b04d657f55a30f72a5db9c3c4240%2Fep.1.v0.1678062037.720.m3u8&r=https%3A%2F%2Fkisskh.co%2F |

## localhost → l1051oqw.cloudatacdn.com (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:gift-1x1 | mp4 | Yandispoiler MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fl1051oqw.cloudatacdn.com%2Fu5kjxa5orlp3sdgge6aymi2gdpjen6aizervhe3ov6br2tcqvpfkp5xmwx7a%2Ff3hyuq95j1~rKlyFQnjiU%3Ftoken%3D3bqi9ns822wl2xe0i4a1a62r%26expiry%3D1798067124049&r=https%3A%2F%2Fplaymogo.com |

## localhost → mc289i.cloudatacdn.com (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dflix | dflix:gravity-of-her-1x3 | mp4 | Doramasflix MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fmc289i.cloudatacdn.com%2Fu5kj7qm7xxp3sdgge4tiwoa2iiesoxk6smelqj354iasdkkzhtf7ilynt2qa%2Fsi7q9216iq~E5GIGjfOjq%3Ftoken%3Dwlzcnuz8g81ylbg4md87tfja%26expiry%3D1798067123019&r=https%3A%2F%2Fdo7go.com |

## localhost → pp249oo.cloudatacdn.com (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:yunchus-vengeance-1x3 | mp4 | Yandispoiler MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fpp249oo.cloudatacdn.com%2Fu5kj74bjtlp3sdgge5fikmkbdukeor7y2j2eutt6jbhpi27jso4cd5jr2hoq%2Fhu0lijinbb~z66mBF1d0U%3Ftoken%3Dz5z70ftjukl8nm6l80zn5tcn%26expiry%3D1798067125351&r=https%3A%2F%2Fplaymogo.com |

## localhost → r1148gsx.cloudatacdn.com (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dflix | dflix:hearthunt-1x1 | mp4 | Doramasflix MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fr1148gsx.cloudatacdn.com%2Fu5kj7r64utp3sdgge6xyiiqhilz7cv7kxrt7e2cgytkcojwuie4mqtkbe4ma%2Ffg0apzvvrx~JaPGknpngl%3Ftoken%3D9os0skn22btdl8pao7eyxwkv%26expiry%3D1798067123630&r=https%3A%2F%2Fdo7go.com |

## localhost → rs318f.cloudatacdn.com (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:sacred-jewel-1x3 | mp4 | Yandispoiler MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Frs318f.cloudatacdn.com%2Fu5kj74frspp3sdgge7eikni6ltwnst4hbaiycq7eqmaahyk62gx3frslezla%2Fuvpjy2710x~jxXDFXqww4%3Ftoken%3Dydrs33k0rg2d1l0gxkv9j9pc%26expiry%3D1798067124745&r=https%3A%2F%2Fplaymogo.com |

## localhost → s248dk.cloudatacdn.com (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:yunchus-vengeance-1x2 | mp4 | Yandispoiler MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fs248dk.cloudatacdn.com%2Fu5kj75bjtlp3sdgge5fikiyyiogjvygcu4uhepnzlnxrte3w3r3huxjvcgma%2Fetgip4bfy6~q18G2REQm5%3Ftoken%3D7ogeim22k3b4tnu33h0b3zr8%26expiry%3D1798067125287&r=https%3A%2F%2Fplaymogo.com |

## localhost → sbplay2.xyz (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| kisskh | kisskh:ep:328 | hls | KissKH HLS | http://localhost:8000/embed?url=https%3A%2F%2Fsbplay2.xyz%2Fe%2F8plx1oz8p9u0%3Fcaption_1%3Dhttps%3A%2F%2Fsub.asianembed.io%26sub_1%3DEnglish |

## localhost → tr232gd.cloudatacdn.com (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:yunchus-vengeance-1x1 | mp4 | Yandispoiler MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Ftr232gd.cloudatacdn.com%2Fu5kj7vjjtlp3sdgge5fikza2jha5eejdpxax43ytp6fmlmdq4xjk7raspeqq%2F0ofu9u981i~O3HmgW1vW1%3Ftoken%3Dz33dk2qsncxdcfmowjdezsgx%26expiry%3D1798067125178&r=https%3A%2F%2Fplaymogo.com |

## localhost → we1047lp.cloudatacdn.com (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| yandi | yandi:ep:gift-1x2 | mp4 | Yandispoiler MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fwe1047lp.cloudatacdn.com%2Fu5kjurezr7p3sdgge7gymjytllpijhdlaioafv36oszmrzgd64fnghfmr3dq%2Fhhkm9zup8z~Z9iGLSowav%3Ftoken%3D134rnvtkprs7c5kt57o557q6%26expiry%3D1798067124132&r=https%3A%2F%2Fplaymogo.com |

## localhost → x319o.cloudatacdn.com (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| dflix | dflix:my-boss-i-love-you-1x1 | mp4 | Doramasflix MP4 | http://localhost:8000/mp4?url=https%3A%2F%2Fx319o.cloudatacdn.com%2Fu5kj7fvnutp3sdgge6xiiocgits3k7vws2k7bton4t2zgnidnafs44wskwkq%2Fll1q5t3ypk~05cOl7wPO1%3Ftoken%3Dagzocsquvfgpct7j1462wyz8%26expiry%3D1798067123135&r=https%3A%2F%2Fdo7go.com |

## sbplay2 (1)

| Fuente | Episodio | Tipo | Nombre | URL |
|---|---|---|---|---|
| kisskh | kisskh:ep:328 | external | KissKH 🌐 | https://sbplay2.xyz/e/8plx1oz8p9u0?caption_1=https://sub.asianembed.io&sub_1=English |
