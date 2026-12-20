// ===== KONSTANTA =====
const UKURAN_HALAMAN = 250;
const WARNA_JALAN = "#e8700a";
const WARNA_SOROT = "#003852";
const WARNA_BATAS_KELURAHAN = "#5b7388";
const ZOOM_AWAL_MAKSIMAL = 16;
const KOORDINAT_AWAL = [-7.7956, 110.3695];
const ZOOM_AWAL = 14;
const LEBAR_PANEL_MIN = 320;
const LEBAR_PANEL_MAX = 760;
const LEBAR_PANEL_AWAL = 440;
const BATAS_LAYAR_KECIL = 768;
const TOLERANSI_KLIK_JALAN_PX = 8;
const UKURAN_SEL_INDEKS = 0.0015; // derajat, sekitar 165 m

const WARNA_TEMATIK_ATRIBUT = {
    JNS_JLN: {
        "Jalan Arteri": "#b91c1c",
        "Jalan Kolektor": "#ea580c",
        "Jalan Lokal": "#0284c7",
        "Jalan Lain": "#7c3aed",
        "-": "#64748b"
    },
    KAPASITAS: {
        "Mobil": "#1d4ed8",
        "Motor": "#b45309",
        "Pedestrian": "#15803d"
    },
    ARAH: {
        "0": "#0f766e",
        "1": "#c026d3"
    },
    PERKERASAN: {
        "Aspal": "#334155",
        "Aspal, Corblock": "#475569",
        "Aspal, Pavingblock": "#57534e",
        "Corblock": "#b45309",
        "Corblock, Paving": "#a16207",
        "Pavingblock": "#d97706",
        "Baja": "#0369a1",
        "Tanpa Perkerasan": "#4d7c0f"
    }
};

const NAMA_ATRIBUT = {
    JNS_JLN: "Jenis Jalan",
    KAPASITAS: "Akses Kendaraan",
    ARAH: "Arah",
    PERKERASAN: "Perkerasan"
};

const LABEL_NILAI = {
    JNS_JLN: { "Jalan Lain": "Jalan Lainnya", "-": "Belum Diklasifikasi" },
    ARAH: { "0": "2 Arah", "1": "1 Arah" },
    PERKERASAN: {
        "Aspal, Corblock": "Aspal & Cor Blok",
        "Aspal, Pavingblock": "Aspal & Paving Block",
        "Corblock": "Cor Blok",
        "Corblock, Paving": "Cor Blok & Paving Block",
        "Pavingblock": "Paving Block"
    }
};

// Hirarki visual: kelas jalan menentukan ketebalan, zoom menentukan skalanya.
const LEBAR_KELAS = {
    "Jalan Arteri": 1.7,
    "Jalan Kolektor": 1.35,
    "Jalan Lokal": 1,
    "Jalan Lain": 0.8,
    "-": 0.8
};
const URUTAN_GAMBAR = {
    "-": 0, "Jalan Lain": 1, "Jalan Lokal": 2, "Jalan Kolektor": 3, "Jalan Arteri": 4
};

function lebarGaris(item, zoom) {
    const skala = zoom <= 12 ? 0.45 : zoom === 13 ? 0.6 : zoom === 14 ? 0.8
        : zoom === 15 ? 1.1 : zoom === 16 ? 1.5 : zoom === 17 ? 2 : 2.6;
    return Number((2 * (LEBAR_KELAS[item.jnsJln] ?? 1) * skala).toFixed(2));
}

function labelNilai(atribut, nilai) {
    return LABEL_NILAI[atribut]?.[nilai] ?? nilai;
}

const PALET_CADANGAN = ["#0284c7", "#16a34a", "#b45309", "#9333ea", "#e11d48", "#0d9488"];

const fmt = (n) => Number(n).toLocaleString("id-ID");
const layarKecil = () => window.innerWidth <= BATAS_LAYAR_KECIL;

// ===== PETA & BASEMAP =====
const map = L.map("map", {
    preferCanvas: true,
    maxZoom: 20
}).setView(KOORDINAT_AWAL, ZOOM_AWAL);

map.createPane("paneKelurahan").style.zIndex = 380;
map.createPane("paneJalan").style.zIndex = 420;
map.createPane("paneHitJalan").style.zIndex = 430;

const rendererJalan = L.canvas({ pane: "paneJalan" });
const rendererSorot = L.canvas({ pane: "paneHitJalan" });

const lampiranCarto =
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> ' +
    '&copy; <a href="https://carto.com/attributions">CARTO</a>';

const cartoTerang = L.tileLayer("https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png", {
    subdomains: "abcd",
    maxZoom: 20,
    attribution: lampiranCarto
});

const cartoBerwarna = L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
    subdomains: "abcd",
    maxZoom: 20,
    attribution: lampiranCarto
});

const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxNativeZoom: 19,
    maxZoom: 20,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
});

const esriSatelit = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
    maxNativeZoom: 19,
    maxZoom: 20,
    attribution: "Tiles &copy; Esri"
});

cartoTerang.addTo(map);

const layerJalan = L.layerGroup().addTo(map);
const layerBatasKelurahan = L.layerGroup().addTo(map);

L.control.layers(
    {
        "Peta terang": cartoTerang,
        "Peta berwarna": cartoBerwarna,
        "OpenStreetMap": osm,
        "Citra satelit": esriSatelit
    },
    {
        "Jaringan jalan": layerJalan,
        "Batas kelurahan": layerBatasKelurahan
    }
).addTo(map);

L.control.scale({ imperial: false, metric: true, position: "bottomright" }).addTo(map);

const koordinatControl = L.control({ position: "bottomright" });
koordinatControl.onAdd = function () {
    const div = L.DomUtil.create("div", "koordinat-peta");
    div.textContent = `Lat: ${KOORDINAT_AWAL[0].toFixed(6)} | Lng: ${KOORDINAT_AWAL[1].toFixed(6)}`;
    L.DomEvent.disableClickPropagation(div);
    return div;
};
koordinatControl.addTo(map);
const koordinatEl = document.querySelector(".koordinat-peta");

const mapContainerEl = map.getContainer();
let boundsJalanTerakhir = null;

function zoomKeSeluruhLayer() {
    if (boundsJalanTerakhir && boundsJalanTerakhir.isValid()) {
        map.fitBounds(boundsJalanTerakhir, { padding: [20, 20], maxZoom: ZOOM_AWAL_MAKSIMAL });
        return;
    }
    const semuaLayer = [];
    layerBatasKelurahan.eachLayer((l) => semuaLayer.push(l));
    if (semuaLayer.length > 0) {
        const bounds = L.featureGroup(semuaLayer).getBounds();
        if (bounds.isValid()) {
            map.fitBounds(bounds, { padding: [20, 20], maxZoom: ZOOM_AWAL_MAKSIMAL });
            return;
        }
    }
    map.setView(KOORDINAT_AWAL, ZOOM_AWAL);
}

const resetViewControl = L.control({ position: "topleft" });
resetViewControl.onAdd = function () {
    const container = L.DomUtil.create("div", "leaflet-bar leaflet-control");
    const btn = L.DomUtil.create("a", "reset-view-btn", container);
    btn.href = "#";
    btn.title = "Tampilkan seluruh jaringan jalan";
    btn.setAttribute("role", "button");
    btn.setAttribute("aria-label", "Tampilkan seluruh jaringan jalan");
    btn.innerHTML = "&#8634;";
    L.DomEvent.on(btn, "click", (e) => {
        L.DomEvent.preventDefault(e);
        L.DomEvent.stopPropagation(e);
        zoomKeSeluruhLayer();
    });
    return container;
};
resetViewControl.addTo(map);

// ===== LEGENDA =====
let petaWarnaTematik = new Map();
let atributTematikAktif = null;

const legendaControl = L.control({ position: "bottomleft" });
legendaControl.onAdd = function () {
    const div = L.DomUtil.create("div", "legenda-peta");
    div.id = "legenda-peta";
    div.innerHTML =
        `<details class="legenda-detail"><summary>Legenda</summary><div id="legenda-isi"></div></details>`;
    div.querySelector("details").open = !layarKecil();
    L.DomEvent.disableClickPropagation(div);
    L.DomEvent.disableScrollPropagation(div);
    return div;
};
legendaControl.addTo(map);

function escapeHTML(nilai) {
    return String(nilai ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function renderLegendaPeta() {
    const isi = document.getElementById("legenda-isi");
    if (!isi) return;

    let tematikHTML = "";
    if (atributTematikAktif && petaWarnaTematik.size > 0) {
        const entri = Array.from(petaWarnaTematik.entries())
            .map(([nilai, warna]) =>
                `<div class="legenda-item">` +
                    `<span class="simbol-tematik" style="background-color:${escapeHTML(warna)};" aria-hidden="true"></span>` +
                    `<span>${escapeHTML(labelNilai(atributTematikAktif, nilai))}</span>` +
                `</div>`)
            .join("");
        tematikHTML =
            `<div class="legenda-subjudul">${escapeHTML(NAMA_ATRIBUT[atributTematikAktif])}</div>` + entri;
    }

    isi.innerHTML =
        (tematikHTML ? "" :
            `<div class="legenda-item"><span class="simbol-garis-jalan" aria-hidden="true"></span><span>Ruas jalan</span></div>`) +
        `<div class="legenda-item"><span class="simbol-garis-kelurahan" aria-hidden="true"></span><span>Batas kelurahan</span></div>` +
        tematikHTML +
        `<p class="legenda-catatan">Garis lebih tebal menandakan kelas jalan lebih tinggi.</p>`;
}
renderLegendaPeta();

// ===== PANEL SAMPING =====
const workspaceEl = document.querySelector(".workspace");
const sidePanelEl = document.getElementById("panel-atribut");
const panelResizerEl = document.getElementById("panel-resizer");
const togglePanelBtn = document.getElementById("toggle-panel-btn");

let jadwalUkuran = null;
function jadwalkanUkuranPeta() {
    if (jadwalUkuran) return;
    jadwalUkuran = requestAnimationFrame(() => {
        jadwalUkuran = null;
        map.invalidateSize({ animate: false });
    });
}

function setPanelTerbuka(terbuka) {
    workspaceEl.classList.toggle("panel-collapsed", !terbuka);
    togglePanelBtn.setAttribute("aria-expanded", String(terbuka));
    const label = terbuka ? "Sembunyikan panel" : "Tampilkan panel";
    togglePanelBtn.setAttribute("aria-label", label);
    togglePanelBtn.title = label;
    setTimeout(() => map.invalidateSize({ animate: false }), 60);
    setTimeout(() => map.invalidateSize({ animate: false }), 320);
}

togglePanelBtn.addEventListener("click", () => {
    setPanelTerbuka(workspaceEl.classList.contains("panel-collapsed"));
});

// Di layar kecil panel berupa laci: mulai tertutup supaya peta langsung terlihat.
setPanelTerbuka(!layarKecil());
window.addEventListener("resize", jadwalkanUkuranPeta);

function aturLebarPanel(px) {
    const lebar = Math.round(Math.min(LEBAR_PANEL_MAX, Math.max(LEBAR_PANEL_MIN, px)));
    workspaceEl.style.setProperty("--lebar-pilihan", `${lebar}px`);
    panelResizerEl.setAttribute("aria-valuenow", String(lebar));
    jadwalkanUkuranPeta();
}

{
    let sedangMenarik = false;
    const bisaDiubah = () => !layarKecil() && !workspaceEl.classList.contains("panel-collapsed");

    panelResizerEl.addEventListener("pointerdown", (e) => {
        if (!bisaDiubah()) return;
        e.preventDefault();
        sedangMenarik = true;
        panelResizerEl.setPointerCapture(e.pointerId);
        document.body.classList.add("is-resizing");
    });
    panelResizerEl.addEventListener("pointermove", (e) => {
        if (!sedangMenarik) return;
        aturLebarPanel(e.clientX - workspaceEl.getBoundingClientRect().left);
    });
    const selesaiMenarik = () => {
        if (!sedangMenarik) return;
        sedangMenarik = false;
        document.body.classList.remove("is-resizing");
        map.invalidateSize({ animate: false });
    };
    panelResizerEl.addEventListener("pointerup", selesaiMenarik);
    panelResizerEl.addEventListener("pointercancel", selesaiMenarik);

    panelResizerEl.addEventListener("keydown", (e) => {
        if (!bisaDiubah() || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
        e.preventDefault();
        aturLebarPanel(sidePanelEl.getBoundingClientRect().width + (e.key === "ArrowRight" ? 24 : -24));
    });
}

// ===== ELEMEN & STATE DATA =====
const tabelBody = document.getElementById("tabel-jalan-body");
const statusData = document.getElementById("status-data");
const infoTabel = document.getElementById("info-tabel");
const inputCariJalan = document.getElementById("cari-jalan");
const tombolResetCari = document.getElementById("reset-cari-jalan");
const selectJnsJln = document.getElementById("filter-jns-jln");
const selectKapasitas = document.getElementById("filter-kapasitas");
const selectArah = document.getElementById("filter-arah");
const selectPerkerasan = document.getElementById("filter-perkerasan");
const selectWarnai = document.getElementById("warnai-berdasarkan");
const btnPrevHalaman = document.getElementById("btn-prev-halaman");
const btnNextHalaman = document.getElementById("btn-next-halaman");
const labelHalaman = document.getElementById("label-halaman");
const filterAktifBadge = document.getElementById("filter-aktif-badge");
const resetFilterAtributBtn = document.getElementById("reset-filter-atribut");

let semuaDataJalan = [];
let dataTersaring = [];
let daftarKelurahanLayer = [];
let halamanAktif = 1;
let kunciFiturAktif = null;
let timerFilter = null;
let itemTerpilih = null;
let itemHover = null;
const petaRowKey = new Map();

function bersihkanNilai(nilai, fallback = "-") {
    if (nilai === null || nilai === undefined) return fallback;
    const teks = String(nilai).trim();
    if (!teks || teks.toUpperCase() === "NULL") return fallback;
    return teks;
}

function setStatus(pesan, tipe = "info") {
    statusData.textContent = pesan;
    statusData.className = tipe === "error" ? "status-peta error"
        : tipe === "sukses" ? "meta-dataset sukses" : "meta-dataset info";
}

function setInfoTabel(pesan, tipe = "info") {
    infoTabel.textContent = pesan;
    infoTabel.className = tipe === "peringatan" ? "status-peta peringatan"
        : tipe === "error" ? "status-peta error" : "meta-ringkas";
}

// ===== TEMATIK =====
function ambilNilaiAtributItem(item, namaAtribut) {
    switch (namaAtribut) {
        case "JNS_JLN": return item.jnsJln;
        case "KAPASITAS": return item.kapasitas;
        case "ARAH": return item.arah;
        case "PERKERASAN": return item.perkerasan;
        default: return "-";
    }
}

function bangunPetaTematik(items, namaAtribut) {
    const mapWarna = new Map();
    if (!namaAtribut) return mapWarna;
    const kamusTetap = WARNA_TEMATIK_ATRIBUT[namaAtribut] || {};
    let idxCadangan = 0;
    items.forEach((item) => {
        const nilai = ambilNilaiAtributItem(item, namaAtribut);
        if (!mapWarna.has(nilai)) {
            mapWarna.set(nilai, kamusTetap[nilai] || PALET_CADANGAN[idxCadangan++ % PALET_CADANGAN.length]);
        }
    });
    return mapWarna;
}

function getWarnaDasarItem(item) {
    if (atributTematikAktif) {
        return petaWarnaTematik.get(ambilNilaiAtributItem(item, atributTematikAktif)) || WARNA_JALAN;
    }
    return WARNA_JALAN;
}

// ===== SOROTAN (satu garis bersama, bukan setStyle per ruas) =====
const opsiSorot = { renderer: rendererSorot, interactive: false };
const garisHover = L.polyline([], { ...opsiSorot, color: WARNA_SOROT, opacity: 0.55, weight: 4 });
const garisPilihBingkai = L.polyline([], { ...opsiSorot, color: "#ffffff", opacity: 0.95, weight: 9 });
const garisPilih = L.polyline([], { ...opsiSorot, color: WARNA_SOROT, opacity: 1, weight: 5 });
[garisHover, garisPilihBingkai, garisPilih].forEach((g) => layerJalan.addLayer(g));

function setHover(item) {
    if (item && item === itemTerpilih) item = null;
    if (item === itemHover) return;
    itemHover = item;
    if (item) {
        garisHover.setLatLngs(item.layer.getLatLngs());
        garisHover.setStyle({ weight: Math.max(4, item.lebar + 2) });
    } else {
        garisHover.setLatLngs([]);
    }
}

function gayaPilihan() {
    if (!itemTerpilih) return;
    const w = Math.max(4, itemTerpilih.lebar + 1.5);
    garisPilih.setStyle({ weight: w });
    garisPilihBingkai.setStyle({ weight: w + 4 });
}

function pilihItem(item) {
    itemTerpilih = item;
    kunciFiturAktif = item.rowKey;
    if (itemHover === item) setHover(null);
    const latlngs = item.layer.getLatLngs();
    garisPilih.setLatLngs(latlngs);
    garisPilihBingkai.setLatLngs(latlngs);
    gayaPilihan();
}

function lepaskanPilihanJalan() {
    itemTerpilih = null;
    kunciFiturAktif = null;
    garisPilih.setLatLngs([]);
    garisPilihBingkai.setLatLngs([]);
    tabelBody.querySelectorAll("tr.aktif-baris").forEach((tr) => tr.classList.remove("aktif-baris"));
}

// ===== SINKRONISASI LAYER DENGAN FILTER =====
function terapkanGayaItem(item) {
    // Untuk ruas yang belum ada di peta: cukup ubah opsi, redraw terjadi saat ditambahkan.
    item.lebar = lebarGaris(item, map.getZoom());
    const o = item.layer.options;
    o.color = item.warna;
    o.weight = item.lebar;
}

function sinkronkanLayerDenganFilter() {
    const atribut = selectWarnai.value || null;
    const warnaBerubah = atribut !== atributTematikAktif;
    atributTematikAktif = atribut;

    if (warnaBerubah) {
        petaWarnaTematik = bangunPetaTematik(semuaDataJalan, atribut);
        semuaDataJalan.forEach((item) => {
            item.warna = getWarnaDasarItem(item);
            if (item.diPeta) item.layer.setStyle({ color: item.warna });
        });
    }

    // Hanya ruas yang statusnya berubah yang ditambah / dihapus dari peta.
    const tambah = [];
    for (const item of semuaDataJalan) {
        if (item.cocok && !item.diPeta) tambah.push(item);
        else if (!item.cocok && item.diPeta) {
            layerJalan.removeLayer(item.layer);
            item.diPeta = false;
        }
    }
    tambah.sort((a, b) => URUTAN_GAMBAR[a.jnsJln] - URUTAN_GAMBAR[b.jnsJln]);
    for (const item of tambah) {
        terapkanGayaItem(item);
        layerJalan.addLayer(item.layer);
        item.diPeta = true;
    }

    setHover(null);
    renderLegendaPeta();
}

function perbaruiLebarGaris() {
    const z = map.getZoom();
    for (const item of semuaDataJalan) {
        if (!item.diPeta) continue;
        const w = lebarGaris(item, z);
        if (w !== item.lebar) {
            item.lebar = w;
            item.layer.setStyle({ weight: w });
        }
    }
    gayaPilihan();
}
map.on("zoomend", () => requestAnimationFrame(perbaruiLebarGaris));

// ===== INDEKS SPASIAL (grid seragam) & HIT-TEST =====
let indeksSel = new Map();
let stampCari = 0;

function eachLatLng(arr, fn) {
    for (const a of arr) {
        if (Array.isArray(a)) eachLatLng(a, fn);
        else fn(a);
    }
}

function bangunIndeks(items) {
    indeksSel = new Map();
    for (const item of items) {
        const [w, s, e, n] = item.bbox;
        const x1 = Math.floor(e / UKURAN_SEL_INDEKS);
        const y1 = Math.floor(n / UKURAN_SEL_INDEKS);
        for (let x = Math.floor(w / UKURAN_SEL_INDEKS); x <= x1; x += 1) {
            for (let y = Math.floor(s / UKURAN_SEL_INDEKS); y <= y1; y += 1) {
                const kunci = x * 1e6 + y;
                const sel = indeksSel.get(kunci);
                if (sel) sel.push(item);
                else indeksSel.set(kunci, [item]);
            }
        }
    }
}

function jarakTitikKeSegmenPx(titik, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const kuadrat = dx * dx + dy * dy;
    if (kuadrat === 0) return Math.hypot(titik.x - a.x, titik.y - a.y);
    const t = Math.max(0, Math.min(1, ((titik.x - a.x) * dx + (titik.y - a.y) * dy) / kuadrat));
    return Math.hypot(titik.x - (a.x + t * dx), titik.y - (a.y + t * dy));
}

function jarakLayerGarisKePx(layer, titikPx) {
    let minimum = Infinity;
    const proses = (rantai) => {
        if (!rantai.length) return;
        if (Array.isArray(rantai[0])) { rantai.forEach(proses); return; }
        let a = map.latLngToLayerPoint(rantai[0]);
        for (let i = 1; i < rantai.length; i += 1) {
            const b = map.latLngToLayerPoint(rantai[i]);
            const d = jarakTitikKeSegmenPx(titikPx, a, b);
            if (d < minimum) minimum = d;
            a = b;
        }
    };
    proses(layer.getLatLngs());
    return minimum;
}

function cariRuasJalanTerdekat(latlng, maksJarakPx = TOLERANSI_KLIK_JALAN_PX) {
    const p = map.latLngToLayerPoint(latlng);
    const barat = map.layerPointToLatLng(p.add([-maksJarakPx, 0])).lng;
    const timur = map.layerPointToLatLng(p.add([maksJarakPx, 0])).lng;
    const selatan = map.layerPointToLatLng(p.add([0, maksJarakPx])).lat;
    const utara = map.layerPointToLatLng(p.add([0, -maksJarakPx])).lat;

    stampCari += 1;
    let terbaik = null;
    let jarakTerbaik = maksJarakPx;
    const x1 = Math.floor(timur / UKURAN_SEL_INDEKS);
    const y1 = Math.floor(utara / UKURAN_SEL_INDEKS);

    for (let x = Math.floor(barat / UKURAN_SEL_INDEKS); x <= x1; x += 1) {
        for (let y = Math.floor(selatan / UKURAN_SEL_INDEKS); y <= y1; y += 1) {
            const sel = indeksSel.get(x * 1e6 + y);
            if (!sel) continue;
            for (const item of sel) {
                if (item.stamp === stampCari) continue;
                item.stamp = stampCari;
                if (!item.diPeta) continue;
                const b = item.bbox;
                if (b[2] < barat || b[0] > timur || b[3] < selatan || b[1] > utara) continue;
                const d = jarakLayerGarisKePx(item.layer, p);
                if (d <= jarakTerbaik) {
                    jarakTerbaik = d;
                    terbaik = item;
                }
            }
        }
    }
    return terbaik;
}

// ===== KURSOR, HOVER, KLIK =====
let frameKursor = null;
let posisiKursor = null;

map.on("mousemove", (e) => {
    if (koordinatEl) {
        koordinatEl.textContent = `Lat: ${e.latlng.lat.toFixed(6)} | Lng: ${e.latlng.lng.toFixed(6)}`;
    }
    posisiKursor = e.latlng;
    if (frameKursor) return;
    frameKursor = requestAnimationFrame(() => {
        frameKursor = null;
        if (map.dragging.moving()) return;
        const item = map.hasLayer(layerJalan) ? cariRuasJalanTerdekat(posisiKursor) : null;
        mapContainerEl.style.cursor = item ? "pointer" : "";
        setHover(item);
    });
});

map.on("mouseout", () => {
    mapContainerEl.style.cursor = "";
    setHover(null);
});

map.on("movestart", () => {
    mapContainerEl.style.cursor = "";
});

// ===== POPUP (satu instance bersama) =====
function formatPanjang(teks) {
    const angka = Number(teks);
    return Number.isFinite(angka) ? `${angka.toLocaleString("id-ID", { maximumFractionDigits: 1 })} m` : "-";
}

function htmlKartu({ judul, kosong, lencana, warna, baris }) {
    const grid = baris
        .map(([k, v]) => `<dt>${escapeHTML(k)}</dt><dd>${escapeHTML(v)}</dd>`)
        .join("");
    return `<div class="kartu-ruas" style="--warna-kelas:${escapeHTML(warna)}">` +
        `<div class="kartu-kepala">` +
            `<strong class="kartu-nama${kosong ? " kosong" : ""}">${escapeHTML(kosong ? "Ruas tanpa nama" : judul)}</strong>` +
            (lencana ? `<span class="kartu-jenis">${escapeHTML(lencana)}</span>` : "") +
        `</div>` +
        `<dl class="kartu-grid">${grid}</dl></div>`;
}

function htmlPopupItem(item) {
    return htmlKartu({
        judul: item.namaJln,
        kosong: item.namaJln === "-",
        lencana: labelNilai("JNS_JLN", item.jnsJln),
        warna: WARNA_TEMATIK_ATRIBUT.JNS_JLN[item.jnsJln] || WARNA_JALAN,
        baris: [
            ["ID", item.id],
            ["Kemantren", item.mskmntrn],
            ["Panjang", formatPanjang(item.panjangM)],
            ["Akses", item.kapasitas],
            ["Perkerasan", labelNilai("PERKERASAN", item.perkerasan)],
            ["Arah", labelNilai("ARAH", item.arah)]
        ]
    });
}

const popupRuas = L.popup({ maxWidth: 300, className: "popup-ruas" });

function bukaPopupItem(item, latlng) {
    popupRuas.setLatLng(latlng || titikTengahItem(item)).setContent(htmlPopupItem(item)).openOn(map);
}

function titikTengahItem(item) {
    let rantai = item.layer.getLatLngs();
    while (Array.isArray(rantai[0])) rantai = rantai[0];
    return rantai[Math.floor(rantai.length / 2)];
}

function pilihDanBukaPopupJalan(item, latlng) {
    pilihItem(item);
    if (item.posisi >= 0) halamanAktif = Math.floor(item.posisi / UKURAN_HALAMAN) + 1;
    renderHalamanTabel();
    bukaPopupItem(item, latlng);
}

// ===== KELURAHAN: HIT-TEST KLIK =====
function titikDiDalamRing(titik, ring) {
    if (!Array.isArray(ring) || ring.length < 3) return false;
    const px = Number(titik?.lng);
    const py = Number(titik?.lat);
    if (!Number.isFinite(px) || !Number.isFinite(py)) return false;
    let diDalam = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-12) + xi)) {
            diDalam = !diDalam;
        }
    }
    return diDalam;
}

function titikDiDalamPolygon(latlng, poly) {
    if (!poly?.length || !titikDiDalamRing(latlng, poly[0])) return false;
    for (let i = 1; i < poly.length; i += 1) {
        if (titikDiDalamRing(latlng, poly[i])) return false;
    }
    return true;
}

function titikDiDalamGeometry(latlng, geometry) {
    if (!geometry || !Array.isArray(geometry.coordinates)) return false;
    if (geometry.type === "Polygon") return titikDiDalamPolygon(latlng, geometry.coordinates);
    if (geometry.type === "MultiPolygon") return geometry.coordinates.some((p) => titikDiDalamPolygon(latlng, p));
    return false;
}

function bukaPopupKelurahanJikaAda(latlng) {
    if (!map.hasLayer(layerBatasKelurahan)) return false;
    const entry = daftarKelurahanLayer.find((e) => titikDiDalamGeometry(latlng, e.feature?.geometry));
    if (!entry) return false;
    L.popup({ maxWidth: 260, className: "popup-ruas" })
        .setLatLng(latlng).setContent(entry.htmlPopup).openOn(map);
    return true;
}

map.on("click", (event) => {
    const item = map.hasLayer(layerJalan) ? cariRuasJalanTerdekat(event.latlng) : null;
    if (item) {
        pilihDanBukaPopupJalan(item, event.latlng);
        return;
    }
    lepaskanPilihanJalan();
    if (!bukaPopupKelurahanJikaAda(event.latlng)) map.closePopup();
});

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        map.closePopup();
        lepaskanPilihanJalan();
    }
});

function fokusKeItem(item) {
    if (!item) return;
    pilihItem(item);
    if (layarKecil()) setPanelTerbuka(false);
    setTimeout(() => {
        map.invalidateSize({ animate: false });
        const bounds = item.layer.getBounds();
        if (bounds.isValid()) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 17 });
        bukaPopupItem(item, titikTengahItem(item));
    }, 120);
}

// ===== TABEL & FILTER =====
function renderHalamanTabel() {
    const totalCocok = dataTersaring.length;
    const totalHalaman = Math.max(1, Math.ceil(totalCocok / UKURAN_HALAMAN));
    halamanAktif = Math.min(Math.max(1, halamanAktif), totalHalaman);

    const indeksAwal = (halamanAktif - 1) * UKURAN_HALAMAN;
    const indeksAkhir = Math.min(indeksAwal + UKURAN_HALAMAN, totalCocok);

    if (totalCocok === 0) {
        tabelBody.innerHTML = `<tr class="baris-kosong"><td colspan="8">Tidak ada ruas yang cocok. Ubah kata kunci atau filter.</td></tr>`;
    } else {
        const html = [];
        for (let i = indeksAwal; i < indeksAkhir; i += 1) {
            const item = dataTersaring[i];
            html.push(
                `<tr data-row-key="${escapeHTML(item.rowKey)}"${item.rowKey === kunciFiturAktif ? ` class="aktif-baris"` : ""}>` +
                `<td>${escapeHTML(item.id)}</td>` +
                `<td>${escapeHTML(item.namaJln)}</td>` +
                `<td>${escapeHTML(labelNilai("JNS_JLN", item.jnsJln))}</td>` +
                `<td>${escapeHTML(item.mskmntrn)}</td>` +
                `<td>${escapeHTML(item.panjangM)}</td>` +
                `<td>${escapeHTML(item.kapasitas)}</td>` +
                `<td>${escapeHTML(labelNilai("PERKERASAN", item.perkerasan))}</td>` +
                `<td>${escapeHTML(labelNilai("ARAH", item.arah))}</td></tr>`
            );
        }
        tabelBody.innerHTML = html.join("");
        tabelBody.querySelector(".aktif-baris")?.scrollIntoView({ block: "nearest" });
    }

    labelHalaman.textContent = `Halaman ${fmt(halamanAktif)} dari ${fmt(totalHalaman)}`;
    btnPrevHalaman.disabled = halamanAktif <= 1 || totalCocok === 0;
    btnNextHalaman.disabled = halamanAktif >= totalHalaman || totalCocok === 0;

    if (totalCocok === 0) {
        setInfoTabel("Tidak ada ruas yang cocok.", "peringatan");
    } else {
        const difilter = totalCocok !== semuaDataJalan.length ? ` · difilter dari ${fmt(semuaDataJalan.length)}` : "";
        setInfoTabel(`${fmt(indeksAwal + 1)}–${fmt(indeksAkhir)} dari ${fmt(totalCocok)} ruas${difilter}`);
    }
}

function terapkanFilter(kataKunci) {
    const q = String(kataKunci ?? inputCariJalan.value ?? "").trim().toLowerCase();
    const valJns = selectJnsJln.value;
    const valKapasitas = selectKapasitas.value;
    const valArah = selectArah.value;
    const valPerkerasan = selectPerkerasan.value;

    const hasil = [];
    for (const item of semuaDataJalan) {
        const ok =
            (!valJns || item.jnsJln === valJns) &&
            (!valKapasitas || item.kapasitas === valKapasitas) &&
            (!valArah || item.arah === valArah) &&
            (!valPerkerasan || item.perkerasan === valPerkerasan) &&
            (!q || item.teksCari.includes(q));
        item.cocok = ok;
        item.posisi = ok ? hasil.length : -1;
        if (ok) hasil.push(item);
    }
    dataTersaring = hasil;

    sinkronkanLayerDenganFilter();

    if (itemTerpilih && !itemTerpilih.cocok) {
        lepaskanPilihanJalan();
        map.closePopup();
    }

    const jumlahAktif = [valJns, valKapasitas, valArah, valPerkerasan, selectWarnai.value].filter(Boolean).length;
    filterAktifBadge.hidden = jumlahAktif === 0;
    filterAktifBadge.textContent = `${jumlahAktif} aktif`;

    halamanAktif = 1;
    renderHalamanTabel();
    document.dispatchEvent(new Event("filterberubah"));
}

[selectJnsJln, selectKapasitas, selectArah, selectPerkerasan, selectWarnai].forEach((sel) => {
    sel.addEventListener("change", () => terapkanFilter());
});

function kosongkanFilterDropdown() {
    [selectJnsJln, selectKapasitas, selectArah, selectPerkerasan, selectWarnai].forEach((s) => { s.value = ""; });
}

resetFilterAtributBtn.addEventListener("click", () => {
    kosongkanFilterDropdown();
    terapkanFilter();
});

tabelBody.addEventListener("click", (event) => {
    const baris = event.target.closest("tr");
    if (!baris?.dataset.rowKey) return;
    kunciFiturAktif = baris.dataset.rowKey;
    tabelBody.querySelectorAll("tr").forEach((tr) => {
        tr.classList.toggle("aktif-baris", tr.dataset.rowKey === kunciFiturAktif);
    });
    fokusKeItem(petaRowKey.get(kunciFiturAktif));
});

inputCariJalan.addEventListener("input", (event) => {
    clearTimeout(timerFilter);
    const nilai = event.target.value;
    timerFilter = setTimeout(() => terapkanFilter(nilai), 150);
});

tombolResetCari.addEventListener("click", () => {
    clearTimeout(timerFilter);
    inputCariJalan.value = "";
    kosongkanFilterDropdown();
    lepaskanPilihanJalan();
    terapkanFilter("");
    inputCariJalan.focus();
});

btnPrevHalaman.addEventListener("click", () => {
    if (halamanAktif > 1) {
        halamanAktif -= 1;
        renderHalamanTabel();
    }
});

btnNextHalaman.addEventListener("click", () => {
    if (halamanAktif < Math.ceil(dataTersaring.length / UKURAN_HALAMAN)) {
        halamanAktif += 1;
        renderHalamanTabel();
    }
});

// ===== PEMUATAN DATA =====
async function ambilGeoJSON(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Gagal memuat ${url} (HTTP ${response.status})`);
    return response.json();
}

const beriJedaGambar = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

async function muatBatasKelurahan(url) {
    try {
        const geojsonData = await ambilGeoJSON(url);
        layerBatasKelurahan.clearLayers();
        daftarKelurahanLayer = [];

        L.geoJSON(geojsonData, {
            pane: "paneKelurahan",
            interactive: false,
            style: () => ({
                color: WARNA_BATAS_KELURAHAN,
                weight: 1.5,
                dashArray: "6 4",
                fillColor: WARNA_SOROT,
                fillOpacity: 0.03
            }),
            onEachFeature: (feature) => {
                const props = feature.properties || {};
                daftarKelurahanLayer.push({
                    feature,
                    htmlPopup: htmlKartu({
                        judul: bersihkanNilai(props.NAMOBJ ?? props.namobj, "Kelurahan"),
                        warna: WARNA_BATAS_KELURAHAN,
                        lencana: "Kelurahan",
                        baris: [["Kemantren", bersihkanNilai(props.WADMKC ?? props.wadmkc, "-")]]
                    })
                });
            }
        }).addTo(layerBatasKelurahan);
        document.dispatchEvent(new Event("datasiap"));
    } catch (err) {
        console.error(err);
    }
}

function bangunItem(feature, nomorUrut) {
    const g = feature.geometry;
    if (!g || (g.type !== "LineString" && g.type !== "MultiLineString")) return null;

    const props = feature.properties || {};
    const idNilai = bersihkanNilai(props.ID ?? props.id, String(nomorUrut));
    const namaJln = bersihkanNilai(props.NAMA_JLN ?? props.nama_jln);
    const jnsJln = bersihkanNilai(props.JNS_JLN ?? props.jns_jln);
    const mskmntrn = bersihkanNilai(props.MSKMNTRN ?? props.mskmntrn);
    const panjangSurvei = Number(props.PANJANG_M ?? props.panjang_m);
    const panjangM = panjangSurvei > 0
        ? String(panjangSurvei)
        : turf.length(feature, { units: "meters" }).toFixed(1);
    const kapasitas = bersihkanNilai(props.KAPASITAS ?? props.kapasitas);
    const perkerasan = bersihkanNilai(props.PERKERASAN ?? props.perkerasan);
    const arah = bersihkanNilai(props.ARAH ?? props.arah);

    const latlngs = L.GeoJSON.coordsToLatLngs(g.coordinates, g.type === "LineString" ? 0 : 1);
    const layer = L.polyline(latlngs, {
        renderer: rendererJalan,
        interactive: false,
        color: WARNA_JALAN,
        weight: 2,
        opacity: 0.92
    });
    layer.feature = feature; // dipakai analisis.js

    let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
    eachLatLng(latlngs, (p) => {
        if (p.lng < w) w = p.lng;
        if (p.lng > e) e = p.lng;
        if (p.lat < s) s = p.lat;
        if (p.lat > n) n = p.lat;
    });

    const labelPerkerasan = labelNilai("PERKERASAN", perkerasan);
    return {
        rowKey: `${nomorUrut}::${idNilai}`,
        id: idNilai,
        namaJln, jnsJln, mskmntrn, panjangM, kapasitas, perkerasan, arah,
        layer,
        bbox: [w, s, e, n],
        warna: WARNA_JALAN,
        lebar: 2,
        cocok: false,
        diPeta: false,
        posisi: -1,
        stamp: 0,
        teksCari: [
            idNilai, namaJln, jnsJln, mskmntrn, panjangM, kapasitas,
            perkerasan, labelPerkerasan,
            perkerasan.replace(/\s+/g, ""), labelPerkerasan.replace(/\s+/g, ""),
            arah, labelNilai("JNS_JLN", jnsJln), labelNilai("ARAH", arah)
        ].join(" ").toLowerCase()
    };
}

async function muatJalanGeoJSON(url) {
    try {
        setStatus("Mengunduh data jalan…");
        const geojsonData = await ambilGeoJSON(url);

        setStatus(`Menggambar ${fmt(geojsonData.features?.length ?? 0)} ruas jalan…`);
        await beriJedaGambar();

        semuaDataJalan.forEach((it) => { if (it.diPeta) layerJalan.removeLayer(it.layer); });
        lepaskanPilihanJalan();
        petaRowKey.clear();

        const items = [];
        (geojsonData.features || []).forEach((feature, i) => {
            const item = bangunItem(feature, i + 1);
            if (item) items.push(item);
        });
        semuaDataJalan = items;
        items.forEach((it) => petaRowKey.set(it.rowKey, it));
        bangunIndeks(items);

        const semua = L.latLngBounds([]);
        items.forEach((it) => semua.extend([[it.bbox[1], it.bbox[0]], [it.bbox[3], it.bbox[2]]]));
        if (semua.isValid()) {
            boundsJalanTerakhir = semua;
            map.fitBounds(semua, { padding: [20, 20], maxZoom: ZOOM_AWAL_MAKSIMAL });
        }

        terapkanFilter(inputCariJalan.value);
        setStatus(`${fmt(items.length)} ruas jalan · Survei lapangan 2026`, "sukses");
        document.dispatchEvent(new Event("datasiap"));
    } catch (err) {
        console.error(err);
        setStatus(`Data jalan gagal dimuat. Buka lewat local server (bukan file://) dan periksa data/jalan_kotajogja.geojson. Detail: ${err.message}`, "error");
        setInfoTabel("Tabel kosong karena data jalan gagal dimuat.", "error");
    }
}

muatBatasKelurahan("data/batas_kelurahan.geojson");
muatJalanGeoJSON("data/jalan_kotajogja.geojson");
