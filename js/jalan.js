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

const paneHitJalan = map.createPane("paneHitJalan");
paneHitJalan.style.zIndex = 430;

const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
});

const googleMaps = L.tileLayer("https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
    maxZoom: 20,
    attribution: "&copy; Google Maps"
});

const googleSatellite = L.tileLayer("https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}", {
    maxZoom: 20,
    attribution: "&copy; Google Satellite"
});

const esriSatelit = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
    maxZoom: 19,
    attribution: "Tiles &copy; Esri"
});

googleMaps.addTo(map);

const layerJalan = L.layerGroup().addTo(map);
const layerBatasKelurahan = L.layerGroup().addTo(map);

L.control.layers(
    {
        "Google Maps": googleMaps,
        "Google Satellite": googleSatellite,
        "OpenStreetMap": osm,
        "Esri Satelit": esriSatelit
    },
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
    if (!mapContainerEl || !latlng) return;

    const diAtasJalan = map.hasLayer(layerJalan) &&
        Boolean(cariRuasJalanTerdekat(latlng, TOLERANSI_KLIK_JALAN_PX));

    mapContainerEl.style.cursor = diAtasJalan ? "pointer" : "";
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
const togglePanelBtn = document.getElementById("toggle-panel-btn");
const tutupPanelBtn = document.getElementById("tutup-panel-btn");
const togglePanelLabel = document.getElementById("toggle-panel-label");
const floatingOpenPanelBtn = document.getElementById("floating-open-panel-btn");

function sinkronkanFloatingOpenPanel() {
    if (!floatingOpenPanelBtn || !workspaceEl) return;
    const panelTertutup = workspaceEl.classList.contains("panel-collapsed");
    const sedangFullscreen = Boolean(document.fullscreenElement);
    floatingOpenPanelBtn.hidden = !(panelTertutup || sedangFullscreen);
}

function setPanelTerbuka(terbuka) {
    if (!workspaceEl) return;
    workspaceEl.classList.toggle("panel-collapsed", !terbuka);

    if (terbuka && sidePanelEl) {
        sidePanelEl.style.display = "flex";
    } else if (!terbuka && sidePanelEl && window.innerWidth > 768) {
        sidePanelEl.style.display = "none";
    } else if (sidePanelEl) {
        sidePanelEl.style.display = "flex";
    }

    if (togglePanelBtn) {
        togglePanelBtn.setAttribute("aria-expanded", String(terbuka));
    }
    if (togglePanelLabel) {
        togglePanelLabel.textContent = terbuka ? "Sembunyikan Panel" : "Tampilkan Panel";
    }

    sinkronkanFloatingOpenPanel();

    setTimeout(() => {
        map.invalidateSize();
    }, 60);
}

togglePanelBtn?.addEventListener("click", () => {
    const sedangTerbuka = !workspaceEl?.classList.contains("panel-collapsed");
    setPanelTerbuka(!sedangTerbuka);
});

tutupPanelBtn?.addEventListener("click", () => {
    setPanelTerbuka(false);
});

floatingOpenPanelBtn?.addEventListener("click", () => {
    if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
    }
    setPanelTerbuka(true);
});

document.addEventListener("fullscreenchange", () => {
    sinkronkanFloatingOpenPanel();
    setTimeout(() => map.invalidateSize(), 100);
});

window.addEventListener("resize", () => {
    if (!sidePanelEl || !workspaceEl) return;
    const tertutup = workspaceEl.classList.contains("panel-collapsed");
    if (window.innerWidth > 768) {
        sidePanelEl.style.display = tertutup ? "none" : "flex";
    } else {
        sidePanelEl.style.display = "flex";
    }
    sinkronkanFloatingOpenPanel();
    map.invalidateSize();
});

sinkronkanFloatingOpenPanel();

const filterAktifBadge = document.getElementById("filter-aktif-badge");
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
        map.invalidateSize();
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
let layerTerpilih = null;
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

    return mapWarna;
}

function getWarnaDasarItem(item) {
    if (atributTematikAktif) {
        const nilai = ambilNilaiAtributItem(item, atributTematikAktif);
        return petaWarnaTematik.get(nilai) || WARNA_JALAN;
    }
    return WARNA_JALAN;
}

function setStyleNormal(layer, tampil = true, warnaDasar = WARNA_JALAN) {
    if (layer && layer.setStyle) {
        layer.setStyle({
            color: warnaDasar,
            weight: tampil ? 3 : 0,
            opacity: tampil ? 0.92 : 0
        });
    }
}

function setStyleHighlight(layer) {
    if (layer && layer.setStyle) {
        layer.setStyle({ color: WARNA_JALAN_HOVER, weight: 5, opacity: 1 });
    }
}

function setInteraksiItem(item, aktif) {
    if (item.layer && item.layer._path) {
        item.layer._path.style.pointerEvents = aktif ? "auto" : "none";
    }
    if (!aktif && item.layer?.isPopupOpen && item.layer.isPopupOpen()) {
        item.layer.closePopup();
    }
}

function sinkronkanStyleLayerDenganFilter(setCocok) {
    atributTematikAktif = tentukanAtributTematikAktif();
    petaWarnaTematik = bangunPetaTematik(semuaDataJalan, atributTematikAktif);

    semuaDataJalan.forEach((item) => {
        const cocok = setCocok.has(item);
        const warnaDasar = getWarnaDasarItem(item);

        if (item.layer === layerTerpilih && cocok) {
            setStyleHighlight(item.layer);
        } else {
            setStyleNormal(item.layer, cocok, warnaDasar);
        }

        setInteraksiItem(item, cocok);
    });

    const adaPencarianTeks = Boolean(inputCariJalan?.value?.trim());
        const adaModeTematik = Boolean(selectWarnai?.value);
        const adaFilterDropdown = Boolean(
            selectJnsJln?.value || selectKapasitas?.value || selectArah?.value || selectPerkerasan?.value
        );
        if (filterAktifBadge) {
            filterAktifBadge.hidden = !(adaFilterDropdown || adaPencarianTeks || adaModeTematik);
        }

    renderLegendaPeta();
}

function pilihLayerJalan(layer) {
    if (layerTerpilih && layerTerpilih !== layer) {
        const itemSebelumnya = semuaDataJalan.find((d) => d.layer === layerTerpilih);
        const cocokSebelumnya = itemSebelumnya ? dataTersaring.includes(itemSebelumnya) : true;
        const warnaSebelumnya = itemSebelumnya ? getWarnaDasarItem(itemSebelumnya) : WARNA_JALAN;
        setStyleNormal(layerTerpilih, cocokSebelumnya, warnaSebelumnya);
    }
    layerTerpilih = layer || null;
    if (layerTerpilih) {
        setStyleHighlight(layerTerpilih);
    }
}

function lepaskanPilihanJalan() {
    if (layerTerpilih) {
        const itemSebelumnya = semuaDataJalan.find((d) => d.layer === layerTerpilih);
        const cocokSebelumnya = itemSebelumnya ? dataTersaring.includes(itemSebelumnya) : true;
        const warnaSebelumnya = itemSebelumnya ? getWarnaDasarItem(itemSebelumnya) : WARNA_JALAN;
        setStyleNormal(layerTerpilih, cocokSebelumnya, warnaSebelumnya);
        layerTerpilih = null;
    }
    kunciFiturAktif = null;
    if (tabelBody) {
        tabelBody.querySelectorAll("tr.aktif-baris").forEach((tr) => {
            tr.classList.remove("aktif-baris");
        });
    }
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

    dataTersaring.forEach((item) => {
        // Lewati ruas yang jauh dari kursor sebelum menghitung per segmen
        if (!item.layer || !item.layer.getBounds().intersects(kotak)) return;
        if (typeof item.layer.eachLayer === "function") {
            item.layer.eachLayer((subLayer) => {
                const d = jarakLayerGarisKeLatLngPx(subLayer, latlng);
                if (d <= jarakTerbaik) {
                    jarakTerbaik = d;
                    terbaik = item;
                }
            });
        } else {
            const d = jarakLayerGarisKeLatLngPx(item.layer, latlng);
            if (d <= jarakTerbaik) {
                jarakTerbaik = d;
                terbaik = item;
            }
        }
    });

    return terbaik;
}

function pilihDanBukaPopupJalan(itemData, latlng) {
    if (!itemData || !itemData.layer) return;
    pilihLayerJalan(itemData.layer);

    kunciFiturAktif = itemData.rowKey;
    const posisi = dataTersaring.findIndex((d) => d.rowKey === kunciFiturAktif);
    if (posisi >= 0) {
        halamanAktif = Math.floor(posisi / UKURAN_HALAMAN) + 1;
    }
    renderHalamanTabel();

    const lokasiPopup = latlng || (itemData.layer.getBounds && itemData.layer.getBounds().isValid()
        ? itemData.layer.getBounds().getCenter()
        : null);
    if (lokasiPopup) {
        itemData.layer.openPopup(lokasiPopup);
    } else {
        itemData.layer.openPopup();
    }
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

function fokusKeLayer(layer) {
    if (!layer) return;
    pilihLayerJalan(layer);

    if (window.innerWidth <= 768) {
        setPanelTerbuka(false);
    }

    setTimeout(() => {
        map.invalidateSize();
        if (layer.getBounds && layer.getBounds().isValid()) {
            map.fitBounds(layer.getBounds(), { padding: [30, 30], maxZoom: 17 });
        } else if (layer.getLatLng) {
            map.setView(layer.getLatLng(), Math.max(map.getZoom(), 16));
        }
        layer.openPopup();
    }, 120);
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
                <td>${escapeHTML(item.namaJln)}</td>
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

    if (totalCocok === 0) {
        setInfoTabel("Tidak ada ruas yang cocok.", "peringatan");
    } else {
        const keterangan = adaFilterAktif ? ` (difilter dari ${semuaDataJalan.length})` : "";
        setInfoTabel(`Menampilkan ${indeksAwal + 1}–${indeksAkhir} dari ${totalCocok} ruas${keterangan}.`);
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

        const itemCocok = semuaDataJalan.find((d) => d.rowKey === kunciDipilih);
        if (itemCocok) {
            fokusKeLayer(itemCocok.layer);
        }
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
        if (selectJnsJln) selectJnsJln.value = "";
        if (selectKapasitas) selectKapasitas.value = "";
        if (selectArah) selectArah.value = "";
        if (selectPerkerasan) selectPerkerasan.value = "";
        if (selectWarnai) selectWarnai.value = "";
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

                    layer.bindPopup(
                        `<div class="popup-jalan">` +
                            `<strong>${escapeHTML(namaJln)}</strong><br>` +
                            `ID: ${escapeHTML(idNilai)}<br>` +
                            `Jenis Jalan: ${escapeHTML(labelNilai("JNS_JLN", jnsJln))}<br>` +
                            `Kemantren: ${escapeHTML(mskmntrn)}<br>` +
                            `Panjang: ${escapeHTML(panjangM)}${panjangM === "-" ? "" : " m"}<br>` +
                            `Akses Kendaraan: ${escapeHTML(kapasitas)}<br>` +
                            `Perkerasan: ${escapeHTML(labelNilai("PERKERASAN", perkerasan))}<br>` +
                            `Arah: ${escapeHTML(labelNilai("ARAH", arah))}` +
                        `</div>`,
                        { maxWidth: 280 }
                    );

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

                    layer.on("mouseover", () => {
                        setStyleHighlight(layer);
                    });

                    layer.on("mouseout", () => {
                        if (layer !== layerTerpilih) {
                            const cocok = dataTersaring.includes(itemData);
                            setStyleNormal(layer, cocok, getWarnaDasarItem(itemData));
                        }
                    });

                    semuaDataJalan.push(itemData);
                }
            });

            geoLayer.addTo(layerJalan);

            if (geoLayer.getBounds && geoLayer.getBounds().isValid()) {
                boundsJalanTerakhir = geoLayer.getBounds();
                map.fitBounds(boundsJalanTerakhir, {
                    padding: [20, 20],
                    maxZoom: ZOOM_AWAL_MAKSIMAL
                });
            }

            setStatus(`${semuaDataJalan.length} ruas jalan · Survei lapangan 2026`, "sukses");
            terapkanFilter(inputCariJalan ? inputCariJalan.value : "");
        })
        .catch((err) => {
            console.error(err);
            setStatus(`Data jalan gagal dimuat. Buka lewat local server (bukan file://) dan periksa data/jalan_kotajogja.geojson. Detail: ${err.message}`, "error");
            setInfoTabel("Tabel kosong karena data jalan gagal dimuat.", "error");
        });
}

map.on("overlayadd", (event) => {
    if (event.layer === layerJalan) {
        sinkronkanStyleLayerDenganFilter(new Set(dataTersaring));
    }
});

muatBatasKelurahan("data/batas_kelurahan.geojson");
muatJalanGeoJSON("data/jalan_kotajogja.geojson");