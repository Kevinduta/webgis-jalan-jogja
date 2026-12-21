const UKURAN_HALAMAN = 250;
const WARNA_JALAN = "#e68b15";
const WARNA_JALAN_HOVER = "#fde047";
const WARNA_BATAS_KELURAHAN = "#dc2626";
const ZOOM_AWAL_MAKSIMAL = 16;
const KOORDINAT_AWAL = [-7.7956, 110.3695];
const ZOOM_AWAL = 14;
const LEBAR_PANEL_MIN = 320;
const LEBAR_PANEL_MAX = 760;
const TOLERANSI_KLIK_JALAN_PX = 8;

// Urutan kunci di sini = urutan di legenda
const WARNA_TEMATIK_ATRIBUT = {
    JNS_JLN: { // hirarki: makin hangat makin tinggi kelasnya, abu-abu = belum ada data
        "Jalan Arteri": "#c62828", "Jalan Kolektor": "#ef7d00", "Jalan Lokal": "#1565c0",
        "Jalan Lain": "#26a69a", "-": "#9e9e9e"
    },
    KAPASITAS: { "Mobil": "#1565c0", "Motor": "#ef7d00", "Pedestrian": "#2e7d32" },
    ARAH: { "0": "#00796b", "1": "#d81b60" },
    PERKERASAN: { // warna mendekati material: aspal gelap, beton abu, paving bata
        "Aspal": "#263238", "Aspal, Corblock": "#546e7a", "Aspal, Pavingblock": "#795548",
        "Corblock": "#90a4ae", "Corblock, Paving": "#bc8f6f", "Pavingblock": "#c2571a",
        "Baja": "#1976d2", "Tanpa Perkerasan": "#a1887f"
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

function labelNilai(atribut, nilai) {
    return LABEL_NILAI[atribut]?.[nilai] ?? nilai;
}

const PALET_CADANGAN = ["#0284c7", "#16a34a", "#b45309", "#9333ea", "#e11d48", "#0d9488"];

const map = L.map("map", {
    preferCanvas: true,
    maxZoom: 20
}).setView(KOORDINAT_AWAL, ZOOM_AWAL);

const paneKelurahan = map.createPane("paneKelurahan");
paneKelurahan.style.zIndex = 380;

const paneJalan = map.createPane("paneJalan");
paneJalan.style.zIndex = 420;

const atribusiOsm = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const urlOsm = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const petaTerang = L.tileLayer(urlOsm, { maxZoom: 20, maxNativeZoom: 19, attribution: atribusiOsm, className: "peta-redup" });
const osm = L.tileLayer(urlOsm, { maxZoom: 20, maxNativeZoom: 19, attribution: atribusiOsm });
const esriSatelit = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 20, maxNativeZoom: 19, attribution: "Tiles &copy; Esri"
});
petaTerang.addTo(map);

const layerJalan = L.layerGroup().addTo(map);
const layerBatasKelurahan = L.layerGroup().addTo(map);

L.control.layers(
    { "OpenStreetMap Grayscale": petaTerang, "OpenStreetMap": osm, "Esri World Imagery": esriSatelit },
    {
        "Jaringan Jalan Kota Yogyakarta": layerJalan,
        "Batas Kelurahan": layerBatasKelurahan
    }
).addTo(map);

L.control.scale({
    imperial: false,
    metric: true,
    position: "bottomright"
}).addTo(map);

const koordinatControl = L.control({ position: "bottomright" });
koordinatControl.onAdd = function () {
    const div = L.DomUtil.create("div", "koordinat-peta");
    div.textContent = `Lat: ${KOORDINAT_AWAL[0].toFixed(6)} | Lng: ${KOORDINAT_AWAL[1].toFixed(6)}`;
    L.DomEvent.disableClickPropagation(div);
    return div;
};
koordinatControl.addTo(map);

let boundsJalanTerakhir = null;
let frameKursor = null;
let posisiKursor = null;
const mapContainerEl = map.getContainer();

function perbaruiCursorPeta(latlng) {
    if (!latlng) return;
    const item = map.hasLayer(layerJalan) ? cariRuasJalanTerdekat(latlng) : null;
    setHover(item);
    mapContainerEl.style.cursor = item ? "pointer" : "";
}

map.on("mousemove", (e) => {
    const el = document.querySelector(".koordinat-peta");
    if (el) {
        el.textContent = `Lat: ${e.latlng.lat.toFixed(6)} | Lng: ${e.latlng.lng.toFixed(6)}`;
    }
    // Maksimal satu pencarian ruas per frame, dan tidak saat peta digeser
    posisiKursor = e.latlng;
    if (!frameKursor) {
        frameKursor = requestAnimationFrame(() => {
            frameKursor = null;
            if (!map.dragging.moving()) perbaruiCursorPeta(posisiKursor);
        });
    }
});

map.on("mouseout", () => {
    posisiKursor = null;
    setHover(null);
    if (mapContainerEl) {
        mapContainerEl.style.cursor = "";
    }
});

map.on("movestart", () => {
    if (mapContainerEl) {
        mapContainerEl.style.cursor = "";
    }
});

function zoomKeSeluruhLayer() {
    if (boundsJalanTerakhir && boundsJalanTerakhir.isValid()) {
        map.fitBounds(boundsJalanTerakhir, {
            padding: [20, 20],
            maxZoom: ZOOM_AWAL_MAKSIMAL
        });
        return;
    }

    const semuaLayer = [];
    semuaDataJalan.forEach(({ layer }) => semuaLayer.push(layer));
    layerBatasKelurahan.eachLayer((l) => semuaLayer.push(l));

    if (semuaLayer.length > 0) {
        const bounds = L.featureGroup(semuaLayer).getBounds();
        if (bounds.isValid()) {
            map.fitBounds(bounds, {
                padding: [20, 20],
                maxZoom: ZOOM_AWAL_MAKSIMAL
            });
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
    btn.title = "Tampilkan seluruh wilayah jaringan jalan";
    btn.setAttribute("role", "button");
    btn.setAttribute("aria-label", "Reset tampilan peta ke seluruh layer");
    btn.innerHTML = "&#8634;";

    L.DomEvent.on(btn, "click", (e) => {
        L.DomEvent.preventDefault(e);
        L.DomEvent.stopPropagation(e);
        zoomKeSeluruhLayer();
    });

    return container;
};
resetViewControl.addTo(map);

let petaWarnaTematik = new Map();
let atributTematikAktif = null;

const legendaControl = L.control({ position: "bottomleft" });
legendaControl.onAdd = function () {
    const div = L.DomUtil.create("div", "legenda-peta");
    div.id = "legenda-peta";
    L.DomEvent.disableClickPropagation(div);
    return div;
};
legendaControl.addTo(map);

function renderLegendaPeta() {
    const div = document.getElementById("legenda-peta");
    if (!div) return;

    let itemTematikHTML = "";
    if (atributTematikAktif && petaWarnaTematik.size > 0) {
        const entri = Array.from(petaWarnaTematik.entries())
            .map(
                ([nilai, warna]) =>
                    `<div class="legenda-item">` +
                        `<span class="simbol-tematik" style="background-color:${escapeHTML(warna)};" aria-hidden="true"></span>` +
                        `<span>${escapeHTML(labelNilai(atributTematikAktif, nilai))}</span>` +
                    `</div>`
            )
            .join("");

        itemTematikHTML =
            `<div class="legenda-subjudul">Tematik ${escapeHTML(NAMA_ATRIBUT[atributTematikAktif])}</div>` +
            entri;
    }

    div.innerHTML = `
        <h3>Legenda</h3>
        ${itemTematikHTML ? "" : `<div class="legenda-item">
            <span class="simbol-garis-jalan" aria-hidden="true"></span>
            <span>Jaringan Jalan</span>
        </div>`}
        <div class="legenda-item">
            <span class="simbol-garis-kelurahan" aria-hidden="true"></span>
            <span>Batas Kelurahan</span>
        </div>
        ${itemTematikHTML}
    `;
}
renderLegendaPeta();

const workspaceEl = document.querySelector(".workspace");
const sidePanelEl = document.getElementById("panel-atribut");
const panelResizerEl = document.getElementById("panel-resizer");
const tutupPanelBtn = document.getElementById("tutup-panel-btn");
let ikonPanelBtn = null;

function setPanelTerbuka(terbuka) {
    workspaceEl.classList.toggle("panel-collapsed", !terbuka);
    const teks = terbuka ? "Sembunyikan panel atribut" : "Tampilkan panel atribut";
    ikonPanelBtn.title = teks;
    ikonPanelBtn.setAttribute("aria-label", teks);
    ikonPanelBtn.setAttribute("aria-expanded", String(terbuka));
}

const kontrolPanel = L.control({ position: "topleft" });
kontrolPanel.onAdd = () => {
    const wadah = L.DomUtil.create("div", "leaflet-bar leaflet-control");
    ikonPanelBtn = L.DomUtil.create("button", "ikon-panel-btn", wadah);
    ikonPanelBtn.type = "button";
    ikonPanelBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/></svg><span>Panel data</span>';
    L.DomEvent.disableClickPropagation(wadah);
    L.DomEvent.on(ikonPanelBtn, "click", () =>
        setPanelTerbuka(workspaceEl.classList.contains("panel-collapsed")));
    return wadah;
};
kontrolPanel.addTo(map);
setPanelTerbuka(true);
tutupPanelBtn.addEventListener("click", () => setPanelTerbuka(false));

let frameUkuran = null;
new ResizeObserver(() => {
    cancelAnimationFrame(frameUkuran);
    frameUkuran = requestAnimationFrame(() => map.invalidateSize({ pan: false }));
}).observe(mapContainerEl);

const resetFilterAtributBtn = document.getElementById("reset-filter-atribut");

if (panelResizerEl && sidePanelEl && workspaceEl) {
    let sedangMenarik = false;

    panelResizerEl.addEventListener("mousedown", (e) => {
        if (window.innerWidth <= 768 || workspaceEl.classList.contains("panel-collapsed")) return;
        e.preventDefault();
        sedangMenarik = true;
        document.body.classList.add("is-resizing");
    });

    window.addEventListener("mousemove", (e) => {
        if (!sedangMenarik) return;
        const rect = workspaceEl.getBoundingClientRect();
        const lebarBaru = Math.min(
            LEBAR_PANEL_MAX,
            Math.max(LEBAR_PANEL_MIN, e.clientX - rect.left)
        );
        sidePanelEl.style.width = `${lebarBaru}px`;
    });

    window.addEventListener("mouseup", () => {
        if (!sedangMenarik) return;
        sedangMenarik = false;
        document.body.classList.remove("is-resizing");
        map.invalidateSize();
    });
}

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

let semuaDataJalan = [];
let dataTersaring = [];
let daftarKelurahanLayer = [];
let halamanAktif = 1;
let kunciFiturAktif = null;
let itemTerpilih = null;
let itemHover = null;
const petaRuas = new Map();
const petak = new Map(); // indeks spasial grid untuk klik dan hover
const UKURAN_PETAK = 0.002;
const popupRuas = L.popup({ maxWidth: 280 });
let layerGeoJalan = null;
let timerFilter = null;

function escapeHTML(nilai) {
    return String(nilai ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function bersihkanNilai(nilai, fallback = "-") {
    if (nilai === null || nilai === undefined) return fallback;
    const teks = String(nilai).trim();
    if (!teks || teks.toUpperCase() === "NULL") return fallback;
    return teks;
}

function formatArah(nilai) {
    const bersih = bersihkanNilai(nilai, "-");
    if (bersih === "0" || bersih === "1") {
        return bersih;
    }
    return bersih;
}

function setStatus(pesan, tipe = "info") {
    if (!statusData) return;
    statusData.textContent = pesan;
    if (tipe === "sukses") {
        statusData.className = "meta-dataset sukses";
    } else if (tipe === "error") {
        statusData.className = "status-peta error";
    } else {
        statusData.className = "meta-dataset info";
    }
}

function setInfoTabel(pesan, tipe = "info") {
    if (!infoTabel) return;
    infoTabel.textContent = pesan;
    if (tipe === "peringatan") {
        infoTabel.className = "status-peta peringatan";
    } else if (tipe === "error") {
        infoTabel.className = "status-peta error";
    } else {
        infoTabel.className = "meta-ringkas";
    }
}

function tentukanAtributTematikAktif() {
    return selectWarnai?.value || null;
}

function ambilNilaiAtributItem(item, namaAtribut) {
    switch (namaAtribut) {
        case "JNS_JLN":
            return item.jnsJln;
        case "KAPASITAS":
            return item.kapasitas;
        case "ARAH":
            return item.arah;
        case "PERKERASAN":
            return item.perkerasan;
        default:
            return "-";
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
            if (kamusTetap[nilai]) {
                mapWarna.set(nilai, kamusTetap[nilai]);
            } else {
                mapWarna.set(nilai, PALET_CADANGAN[idxCadangan % PALET_CADANGAN.length]);
                idxCadangan += 1;
            }
        }
    });

    const urutan = Object.keys(kamusTetap);
    const posisi = (v) => (urutan.indexOf(v) + 1) || urutan.length + 1;
    return new Map([...mapWarna].sort(([a], [b]) => posisi(a) - posisi(b)));
}

function getWarnaDasarItem(item) {
    if (atributTematikAktif) {
        const nilai = ambilNilaiAtributItem(item, atributTematikAktif);
        return petaWarnaTematik.get(nilai) || WARNA_JALAN;
    }
    return WARNA_JALAN;
}

const LEBAR_KELAS = { "Jalan Arteri": 2.2, "Jalan Kolektor": 1.7, "Jalan Lokal": 1.2 };

function gayaRuas(item) {
    const z = map.getZoom();
    const skala = z <= 13 ? 0.9 : z === 14 ? 1.2 : z === 15 ? 1.6 : z === 16 ? 2.2 : 3;
    const lebar = (LEBAR_KELAS[item.jnsJln] ?? 1) * skala;
    if (item === itemTerpilih) return { color: "#e00000", weight: lebar + 4, opacity: 1 };
    if (item === itemHover) return { color: WARNA_JALAN_HOVER, weight: lebar + 3, opacity: 1 };
    return { color: getWarnaDasarItem(item), weight: lebar, opacity: 0.92 };
}

function gambar(item) {
    if (item) item.layer.setStyle(gayaRuas(item));
}

function setHover(item) {
    if (item === itemHover) return;
    const lama = itemHover;
    itemHover = item;
    gambar(lama);
    gambar(item);
}

map.on("zoomend", () => dataTersaring.forEach(gambar));

function sinkronkanStyleLayerDenganFilter(setCocok) {
    atributTematikAktif = tentukanAtributTematikAktif();
    petaWarnaTematik = bangunPetaTematik(semuaDataJalan, atributTematikAktif);
    itemHover = null;
    if (itemTerpilih && !setCocok.has(itemTerpilih)) lepaskanPilihanJalan();

    // Ruas yang tersaring benar-benar dilepas, jadi tidak ikut digambar
    semuaDataJalan.forEach((item) => {
        if (!setCocok.has(item)) {
            layerGeoJalan.removeLayer(item.layer);
            return;
        }
        gambar(item);
        layerGeoJalan.addLayer(item.layer);
    });
    renderChip();
    renderLegendaPeta();
}

function renderChip() {
    const aktif = [selectJnsJln, selectKapasitas, selectArah, selectPerkerasan].filter((s) => s.value);
    document.getElementById("chip-filter").innerHTML = aktif.map((s) =>
        `<button type="button" class="chip" data-id="${s.id}" aria-label="Hapus filter ${escapeHTML(s.selectedOptions[0].text)}">` +
        `${escapeHTML(s.selectedOptions[0].text)} &times;</button>`).join("");
}

document.getElementById("chip-filter").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    document.getElementById(chip.dataset.id).value = "";
    terapkanFilter();
});

function pilihItem(item) {
    const lama = itemTerpilih;
    itemTerpilih = item;
    gambar(lama);
    gambar(item);
    item?.layer.bringToFront();
}

function lepaskanPilihanJalan() {
    const lama = itemTerpilih;
    itemTerpilih = null;
    kunciFiturAktif = null;
    if (lama) gambar(lama);
    map.closePopup(popupRuas);
    tabelBody?.querySelectorAll("tr.aktif-baris").forEach((tr) => tr.classList.remove("aktif-baris"));
}

function bukaPopupRuas(item, latlng) {
    const rinci = [
        ["ID", item.id],
        ["Jenis", labelNilai("JNS_JLN", item.jnsJln)],
        ["Kemantren", item.mskmntrn],
        ["Panjang", `${item.panjangM} m`],
        ["Akses", item.kapasitas],
        ["Perkerasan", labelNilai("PERKERASAN", item.perkerasan)],
        ["Arah", labelNilai("ARAH", item.arah)]
    ].map(([k, v]) => `<dt>${k}</dt><dd>${escapeHTML(v)}</dd>`).join("");
    popupRuas
        .setLatLng(latlng || item.layer.getBounds().getCenter())
        .setContent(`<div class="popup-jalan"><strong>${escapeHTML(namaTampil(item))}</strong><dl>${rinci}</dl></div>`)
        .openOn(map);
}

function namaTampil(item) {
    return item.namaJln === "-" ? "Tanpa nama" : item.namaJln;
}

function kunciPetak(bounds) {
    const n = (v) => Math.floor(v / UKURAN_PETAK);
    const kunci = [];
    for (let x = n(bounds.getWest()); x <= n(bounds.getEast()); x += 1) {
        for (let y = n(bounds.getSouth()); y <= n(bounds.getNorth()); y += 1) kunci.push(`${x}:${y}`);
    }
    return kunci;
}

function jarakTitikKeSegmenPx(titikPx, aPx, bPx) {
    const dx = bPx.x - aPx.x;
    const dy = bPx.y - aPx.y;
    const panjangKuadrat = dx * dx + dy * dy;
    if (panjangKuadrat === 0) {
        return titikPx.distanceTo(aPx);
    }
    let t = ((titikPx.x - aPx.x) * dx + (titikPx.y - aPx.y) * dy) / panjangKuadrat;
    t = Math.max(0, Math.min(1, t));
    const proyeksi = L.point(aPx.x + t * dx, aPx.y + t * dy);
    return titikPx.distanceTo(proyeksi);
}

function jarakLayerGarisKeLatLngPx(layer, latlng) {
    if (!layer || typeof layer.getLatLngs !== "function") return Infinity;
    const titikKlikPx = map.latLngToLayerPoint(latlng);
    let jarakMinimum = Infinity;

    const prosesRantai = (rantai) => {
        if (!Array.isArray(rantai) || rantai.length === 0) return;
        if (Array.isArray(rantai[0])) {
            rantai.forEach(prosesRantai);
            return;
        }
        for (let i = 0; i < rantai.length - 1; i += 1) {
            const p1 = rantai[i];
            const p2 = rantai[i + 1];
            if (!p1 || !p2 || typeof p1.lat !== "number" || typeof p2.lat !== "number") continue;
            const d = jarakTitikKeSegmenPx(
                titikKlikPx,
                map.latLngToLayerPoint(p1),
                map.latLngToLayerPoint(p2)
            );
            if (d < jarakMinimum) {
                jarakMinimum = d;
            }
        }
    };

    prosesRantai(layer.getLatLngs());
    return jarakMinimum;
}

function cariRuasJalanTerdekat(latlng, maksJarakPx = TOLERANSI_KLIK_JALAN_PX) {
    let terbaik = null;
    let jarakTerbaik = maksJarakPx;

    const p = map.latLngToLayerPoint(latlng);
    const kotak = L.latLngBounds(
        map.layerPointToLatLng(p.subtract([maksJarakPx, maksJarakPx])),
        map.layerPointToLatLng(p.add([maksJarakPx, maksJarakPx]))
    );

    const calon = new Set();
    kunciPetak(kotak).forEach((k) => petak.get(k)?.forEach((item) => calon.add(item)));
    calon.forEach((item) => {
        if (!layerGeoJalan?.hasLayer(item.layer) || !item.layer.getBounds().intersects(kotak)) return;
        const d = jarakLayerGarisKeLatLngPx(item.layer, latlng);
        if (d <= jarakTerbaik) {
            jarakTerbaik = d;
            terbaik = item;
        }
    });

    return terbaik;
}

function pilihDanBukaPopupJalan(item, latlng) {
    pilihItem(item);
    kunciFiturAktif = item.rowKey;
    const posisi = dataTersaring.indexOf(item);
    if (posisi >= 0) halamanAktif = Math.floor(posisi / UKURAN_HALAMAN) + 1;
    renderHalamanTabel();
    tabelBody.querySelector("tr.aktif-baris")?.scrollIntoView({ block: "nearest" });
    bukaPopupRuas(item, latlng);
}

function titikDiDalamRing(titik, ring) {
    if (!Array.isArray(ring) || ring.length < 3) return false;
    const px = Number(titik?.lng);
    const py = Number(titik?.lat);
    if (!Number.isFinite(px) || !Number.isFinite(py)) return false;

    let diDalam = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const ptI = ring[i];
        const ptJ = ring[j];
        if (!Array.isArray(ptI) || !Array.isArray(ptJ)) continue;

        const xi = Number(ptI[0]);
        const yi = Number(ptI[1]);
        const xj = Number(ptJ[0]);
        const yj = Number(ptJ[1]);
        if (![xi, yi, xj, yj].every(Number.isFinite)) continue;

        const bersinggungan = ((yi > py) !== (yj > py)) &&
            (px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-12) + xi);
        if (bersinggungan) diDalam = !diDalam;
    }
    return diDalam;
}

function titikDiDalamPolygonGeoJSON(latlng, geometry) {
    if (!geometry) return false;
    const { type, coordinates } = geometry;
    if (!Array.isArray(coordinates)) return false;

    if (type === "Polygon") {
        if (!coordinates.length) return false;
        if (!titikDiDalamRing(latlng, coordinates[0])) return false;
        for (let i = 1; i < coordinates.length; i += 1) {
            if (titikDiDalamRing(latlng, coordinates[i])) return false;
        }
        return true;
    }

    if (type === "MultiPolygon") {
        return coordinates.some((poly) => {
            if (!Array.isArray(poly) || !poly.length) return false;
            if (!titikDiDalamRing(latlng, poly[0])) return false;
            for (let i = 1; i < poly.length; i += 1) {
                if (titikDiDalamRing(latlng, poly[i])) return false;
            }
            return true;
        });
    }

    return false;
}

function bukaPopupKelurahanJikaAda(latlng) {
    if (!map.hasLayer(layerBatasKelurahan)) return false;

    for (let i = 0; i < daftarKelurahanLayer.length; i += 1) {
        const entry = daftarKelurahanLayer[i];
        if (titikDiDalamPolygonGeoJSON(latlng, entry.feature?.geometry)) {
            L.popup({ maxWidth: 260 })
                .setLatLng(latlng)
                .setContent(entry.htmlPopup)
                .openOn(map);
            return true;
        }
    }
    return false;
}

map.on("click", (event) => {
    const ruasTerdekat = map.hasLayer(layerJalan)
        ? cariRuasJalanTerdekat(event.latlng, TOLERANSI_KLIK_JALAN_PX)
        : null;

    if (ruasTerdekat) {
        pilihDanBukaPopupJalan(ruasTerdekat, event.latlng);
        return;
    }

    lepaskanPilihanJalan();
    bukaPopupKelurahanJikaAda(event.latlng);
});

function fokusKeItem(item) {
    pilihItem(item);
    if (window.innerWidth <= 768) setPanelTerbuka(false);
    map.fitBounds(item.layer.getBounds(), { padding: [30, 30], maxZoom: 17 });
    bukaPopupRuas(item);
}

function renderHalamanTabel() {
    if (!tabelBody) return;

    const totalCocok = dataTersaring.length;
    const totalHalaman = Math.max(1, Math.ceil(totalCocok / UKURAN_HALAMAN));

    if (halamanAktif > totalHalaman) {
        halamanAktif = totalHalaman;
    }
    if (halamanAktif < 1) {
        halamanAktif = 1;
    }

    const indeksAwal = (halamanAktif - 1) * UKURAN_HALAMAN;
    const indeksAkhir = Math.min(indeksAwal + UKURAN_HALAMAN, totalCocok);
    const potongan = dataTersaring.slice(indeksAwal, indeksAkhir);

    tabelBody.innerHTML = "";

    if (potongan.length === 0) {
        const trKosong = document.createElement("tr");
        trKosong.innerHTML = `<td colspan="8">Tidak ada ruas yang cocok. Ubah kata kunci atau filter.</td>`;
        tabelBody.appendChild(trKosong);
    } else {
        const fragment = document.createDocumentFragment();
        potongan.forEach((item) => {
            const tr = document.createElement("tr");
            tr.style.cursor = "pointer";
            tr.dataset.rowKey = item.rowKey;
            tr.dataset.id = String(item.id);
            if (item.rowKey === kunciFiturAktif) {
                tr.classList.add("aktif-baris");
            }

            tr.innerHTML = `
                <td>${escapeHTML(item.id)}</td>
                <td>${escapeHTML(namaTampil(item))}</td>
                <td>${escapeHTML(labelNilai("JNS_JLN", item.jnsJln))}</td>
                <td>${escapeHTML(item.mskmntrn)}</td>
                <td>${escapeHTML(item.panjangM)}</td>
                <td>${escapeHTML(item.kapasitas)}</td>
                <td>${escapeHTML(labelNilai("PERKERASAN", item.perkerasan))}</td>
                <td>${escapeHTML(labelNilai("ARAH", item.arah))}</td>
            `;

            fragment.appendChild(tr);
        });
        tabelBody.appendChild(fragment);
    }

    if (labelHalaman) {
        labelHalaman.textContent = `Halaman ${halamanAktif} dari ${totalHalaman}`;
    }
    if (btnPrevHalaman) {
        btnPrevHalaman.disabled = halamanAktif <= 1 || totalCocok === 0;
    }
    if (btnNextHalaman) {
        btnNextHalaman.disabled = halamanAktif >= totalHalaman || totalCocok === 0;
    }

    const adaFilterAktif = totalCocok !== semuaDataJalan.length;

    const angka = (n) => n.toLocaleString("id-ID");
    if (totalCocok === 0) {
        setInfoTabel("Tidak ada ruas yang cocok.", "peringatan");
    } else {
        setInfoTabel(adaFilterAktif ? `${angka(totalCocok)} dari ${angka(semuaDataJalan.length)} ruas` : `${angka(totalCocok)} ruas`);
    }
}

function terapkanFilter(kataKunci) {
    const q = String(kataKunci ?? inputCariJalan?.value ?? "").trim().toLowerCase();
    const valJns = selectJnsJln?.value || "";
    const valKapasitas = selectKapasitas?.value || "";
    const valArah = selectArah?.value || "";
    const valPerkerasan = selectPerkerasan?.value || "";

    dataTersaring = semuaDataJalan.filter((item) => {
        if (valJns && item.jnsJln !== valJns) return false;
        if (valKapasitas && item.kapasitas !== valKapasitas) return false;
        if (valArah && item.arah !== valArah) return false;
        if (valPerkerasan && item.perkerasan !== valPerkerasan) return false;
        if (q && !item.teksCari.includes(q)) return false;
        return true;
    });

    sinkronkanStyleLayerDenganFilter(new Set(dataTersaring));
    halamanAktif = 1;
    renderHalamanTabel();
    document.dispatchEvent(new Event("filterberubah"));
}

[selectJnsJln, selectKapasitas, selectArah, selectPerkerasan, selectWarnai].forEach((sel) => {
    sel?.addEventListener("change", () => {
        terapkanFilter();
    });
});

resetFilterAtributBtn?.addEventListener("click", () => {
    if (selectJnsJln) selectJnsJln.value = "";
    if (selectKapasitas) selectKapasitas.value = "";
    if (selectArah) selectArah.value = "";
    if (selectPerkerasan) selectPerkerasan.value = "";
    if (selectWarnai) selectWarnai.value = "";
    terapkanFilter();
});

if (tabelBody) {
    tabelBody.addEventListener("click", (event) => {
        const baris = event.target.closest("tr");
        if (!baris || !baris.dataset.rowKey) return;

        const kunciDipilih = baris.dataset.rowKey;
        kunciFiturAktif = kunciDipilih;

        tabelBody.querySelectorAll("tr").forEach((tr) => {
            tr.classList.toggle("aktif-baris", tr.dataset.rowKey === kunciDipilih);
        });

        const item = petaRuas.get(kunciDipilih);
        if (item) fokusKeItem(item);
    });
}

if (inputCariJalan) {
    inputCariJalan.addEventListener("input", (event) => {
        clearTimeout(timerFilter);
        const nilai = event.target.value;
        timerFilter = setTimeout(() => {
            terapkanFilter(nilai);
        }, 150);
    });
}

if (tombolResetCari && inputCariJalan) {
    tombolResetCari.addEventListener("click", () => {
        clearTimeout(timerFilter);
        inputCariJalan.value = "";
        lepaskanPilihanJalan();
        terapkanFilter("");
        inputCariJalan.focus();
    });
}

if (btnPrevHalaman) {
    btnPrevHalaman.addEventListener("click", () => {
        if (halamanAktif > 1) {
            halamanAktif -= 1;
            renderHalamanTabel();
        }
    });
}

if (btnNextHalaman) {
    btnNextHalaman.addEventListener("click", () => {
        const totalHalaman = Math.max(1, Math.ceil(dataTersaring.length / UKURAN_HALAMAN));
        if (halamanAktif < totalHalaman) {
            halamanAktif += 1;
            renderHalamanTabel();
        }
    });
}

function muatBatasKelurahan(url) {
    fetch(url)
        .then((response) => {
            if (!response.ok) {
                throw new Error(`Gagal memuat ${url} (HTTP ${response.status})`);
            }
            return response.json();
        })
        .then((geojsonData) => {
            layerBatasKelurahan.clearLayers();
            daftarKelurahanLayer = [];

            const kelurahanLayer = L.geoJSON(geojsonData, {
                pane: "paneKelurahan",
                interactive: false,
                style: () => ({
                    color: WARNA_BATAS_KELURAHAN,
                    weight: 2,
                    dashArray: "6 4",
                    fillColor: "#ef4444",
                    fillOpacity: 0.04,
                    interactive: false
                }),
                onEachFeature: (feature) => {
                    const props = feature.properties || {};
                    const namaKelurahan = bersihkanNilai(props.NAMOBJ ?? props.namobj, "Kelurahan");
                    const namaKemantren = bersihkanNilai(props.WADMKC ?? props.wadmkc, "-");
                    const htmlPopup =
                        `<div class="popup-jalan">` +
                            `<strong>${escapeHTML(namaKelurahan)}</strong><br>` +
                            `Kemantren: ${escapeHTML(namaKemantren)}` +
                        `</div>`;

                    daftarKelurahanLayer.push({
                        feature,
                        htmlPopup
                    });
                }
            });

            kelurahanLayer.addTo(layerBatasKelurahan);
        })
        .catch((err) => {
            console.error(err);
        });
}

function muatJalanGeoJSON(url) {
    fetch(url)
        .then((response) => {
            if (!response.ok) {
                throw new Error(`Gagal memuat ${url} (HTTP ${response.status})`);
            }
            return response.json();
        })
        .then((geojsonData) => {
            layerJalan.clearLayers();
            lepaskanPilihanJalan();
            semuaDataJalan = [];
            petaRuas.clear();
            petak.clear();
            let nomorUrut = 0;

            const geoLayer = L.geoJSON(geojsonData, {
                pane: "paneJalan",
                interactive: false,
                style: () => ({
                    color: WARNA_JALAN,
                    weight: 3,
                    opacity: 0.92,
                    interactive: false
                }),
                onEachFeature: (feature, layer) => {
                    nomorUrut += 1;
                    const props = feature.properties || {};

                    const idNilai = bersihkanNilai(props.ID ?? props.id, String(nomorUrut));
                    const rowKey = `${nomorUrut}::${idNilai}`;
                    const namaJln = bersihkanNilai(props.NAMA_JLN ?? props.nama_jln);
                    const jnsJln = bersihkanNilai(props.JNS_JLN ?? props.jns_jln);
                    const mskmntrn = bersihkanNilai(props.MSKMNTRN ?? props.mskmntrn);
                    const panjangSurvei = Number(props.PANJANG_M ?? props.panjang_m);
                    const panjangM = panjangSurvei > 0
                        ? String(panjangSurvei)
                        : turf.length(feature, { units: "meters" }).toFixed(1);
                    const kapasitas = bersihkanNilai(props.KAPASITAS ?? props.kapasitas);
                    const perkerasan = bersihkanNilai(props.PERKERASAN ?? props.perkerasan);
                    const arah = formatArah(props.ARAH ?? props.arah);

                    const perkerasanLabel = labelNilai("PERKERASAN", perkerasan);
                    const varianPerkerasan = [
                        perkerasan,
                        perkerasanLabel,
                        perkerasan.replace(/\s+/g, ""),
                        perkerasanLabel.replace(/\s+/g, "")
                    ];

                    const itemData = {
                        rowKey,
                        id: idNilai,
                        namaJln,
                        jnsJln,
                        mskmntrn,
                        panjangM,
                        kapasitas,
                        perkerasan,
                        arah,
                        layer,
                        teksCari: [
                            idNilai,
                            namaJln,
                            jnsJln,
                            mskmntrn,
                            panjangM,
                            kapasitas,
                            ...varianPerkerasan,
                            arah,
                            labelNilai("JNS_JLN", jnsJln),
                            labelNilai("ARAH", arah)
                        ].join(" ").toLowerCase()
                    };

                    semuaDataJalan.push(itemData);
                    petaRuas.set(rowKey, itemData);
                    kunciPetak(layer.getBounds()).forEach((k) => {
                        if (!petak.has(k)) petak.set(k, []);
                        petak.get(k).push(itemData);
                    });
                }
            });

            layerGeoJalan = geoLayer;
            geoLayer.addTo(layerJalan);

            if (geoLayer.getBounds && geoLayer.getBounds().isValid()) {
                boundsJalanTerakhir = geoLayer.getBounds();
                map.fitBounds(boundsJalanTerakhir, {
                    padding: [20, 20],
                    maxZoom: ZOOM_AWAL_MAKSIMAL
                });
            }

            statusData.hidden = true;
            terapkanFilter(inputCariJalan ? inputCariJalan.value : "");
        })
        .catch((err) => {
            console.error(err);
            setStatus(`Data jalan gagal dimuat. Buka lewat local server (bukan file://) dan periksa data/jalan_kotajogja.geojson. Detail: ${err.message}`, "error");
            setInfoTabel("Tabel kosong karena data jalan gagal dimuat.", "error");
        });
}

muatBatasKelurahan("data/batas_kelurahan.geojson");
muatJalanGeoJSON("data/jalan_kotajogja.geojson");