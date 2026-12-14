const UKURAN_HALAMAN = 250;
const WARNA_JALAN = "#e68b15";
const WARNA_JALAN_HOVER = "#fde047";
const WARNA_BATAS_KELURAHAN = "#dc2626";
const ZOOM_AWAL_MAKSIMAL = 16;
const KOORDINAT_AWAL = [-7.7956, 110.3695];
const ZOOM_AWAL = 14;
const LEBAR_PANEL_MIN = 320;
const LEBAR_PANEL_MAX = 760;

// Pemetaan warna tematik yang selaras dengan karakteristik atribut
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
        "Motor": "#d97706",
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
        "Corblock, Paving": "#ca8a04",
        "Pavingblock": "#eab308",
        "Baja": "#0369a1",
        "Tanpa Perkerasan": "#4d7c0f"
    }
};

const PALET_CADANGAN = ["#0284c7", "#16a34a", "#d97706", "#9333ea", "#e11d48", "#0d9488"];

const map = L.map("map", {
    preferCanvas: true,
    maxZoom: 20
}).setView(KOORDINAT_AWAL, ZOOM_AWAL);

// Pane khusus agar batas kelurahan berada di bawah dan garis jalan + hit-area di atas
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

// Skala grafis metrik
L.control.scale({
    imperial: false,
    metric: true,
    position: "bottomright"
}).addTo(map);

// Kontrol kursor koordinat (Lat / Lng)
const koordinatControl = L.control({ position: "bottomright" });
koordinatControl.onAdd = function () {
    const div = L.DomUtil.create("div", "koordinat-peta");
    div.textContent = `Lat: ${KOORDINAT_AWAL[0].toFixed(6)} | Lng: ${KOORDINAT_AWAL[1].toFixed(6)}`;
    L.DomEvent.disableClickPropagation(div);
    return div;
};
koordinatControl.addTo(map);

map.on("mousemove", (e) => {
    const el = document.querySelector(".koordinat-peta");
    if (el) {
        el.textContent = `Lat: ${e.latlng.lat.toFixed(6)} | Lng: ${e.latlng.lng.toFixed(6)}`;
    }
});

let boundsJalanTerakhir = null;

// Fungsi zoom ke seluruh wilayah jaringan jalan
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

// Tombol Reset View di pojok kiri atas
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

// Legenda peta (mendukung mode tematik saat filter aktif)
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
                        `<span>${escapeHTML(nilai)}</span>` +
                    `</div>`
            )
            .join("");

        itemTematikHTML =
            `<div class="legenda-subjudul">Tematik ${escapeHTML(atributTematikAktif)}</div>` +
            entri;
    }

    div.innerHTML = `
        <h3>Legenda</h3>
        <div class="legenda-item">
            <span class="simbol-garis-jalan" aria-hidden="true"></span>
            <span>Jaringan Jalan</span>
        </div>
        <div class="legenda-item">
            <span class="simbol-garis-kelurahan" aria-hidden="true"></span>
            <span>Batas Kelurahan</span>
        </div>
        ${itemTematikHTML}
    `;
}
renderLegendaPeta();

// Kontrol slide / buka-tutup panel kiri & floating pill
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

// Floating pill filter & tematik
const floatingFilterToggle = document.getElementById("floating-filter-toggle");
const floatingFilterPopover = document.getElementById("floating-filter-popover");
const filterAktifBadge = document.getElementById("filter-aktif-badge");
const resetFilterAtributBtn = document.getElementById("reset-filter-atribut");

floatingFilterToggle?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!floatingFilterPopover) return;
    const akanBuka = floatingFilterPopover.hidden;
    floatingFilterPopover.hidden = !akanBuka;
    floatingFilterToggle.setAttribute("aria-expanded", String(akanBuka));
});

document.addEventListener("click", (e) => {
    if (!floatingFilterPopover || floatingFilterPopover.hidden) return;
    const wrapper = document.getElementById("floating-filter-wrapper");
    if (wrapper && !wrapper.contains(e.target)) {
        floatingFilterPopover.hidden = true;
        floatingFilterToggle?.setAttribute("aria-expanded", "false");
    }
});

// Resizable drawer pada batas kanan panel kiri (desktop)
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
const btnPrevHalaman = document.getElementById("btn-prev-halaman");
const btnNextHalaman = document.getElementById("btn-next-halaman");
const labelHalaman = document.getElementById("label-halaman");

let semuaDataJalan = [];
let dataTersaring = [];
let halamanAktif = 1;
let idFiturAktif = null;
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
    if (selectJnsJln?.value) return "JNS_JLN";
    if (selectKapasitas?.value) return "KAPASITAS";
    if (selectArah?.value) return "ARAH";
    if (selectPerkerasan?.value) return "PERKERASAN";
    return null;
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
    if (item.hitLayer && item.hitLayer._path) {
        item.hitLayer._path.style.pointerEvents = aktif ? "auto" : "none";
    }
    if (item.layer && item.layer._path) {
        item.layer._path.style.pointerEvents = aktif ? "auto" : "none";
    }
    if (!aktif && item.layer.isPopupOpen && item.layer.isPopupOpen()) {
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

    const adaFilterDropdown = Boolean(
        selectJnsJln?.value || selectKapasitas?.value || selectArah?.value || selectPerkerasan?.value
    );
    if (filterAktifBadge) {
        filterAktifBadge.hidden = !adaFilterDropdown;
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
    idFiturAktif = null;
    if (tabelBody) {
        tabelBody.querySelectorAll("tr.aktif-baris").forEach((tr) => {
            tr.classList.remove("aktif-baris");
        });
    }
}

map.on("click", () => {
    lepaskanPilihanJalan();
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
        trKosong.innerHTML = `<td colspan="8">Tidak terdapat ruas jalan yang sesuai dengan kriteria filter.</td>`;
        tabelBody.appendChild(trKosong);
    } else {
        const fragment = document.createDocumentFragment();
        potongan.forEach((item) => {
            const tr = document.createElement("tr");
            tr.style.cursor = "pointer";
            tr.dataset.id = String(item.id);
            if (item.id === idFiturAktif) {
                tr.classList.add("aktif-baris");
            }

            tr.innerHTML = `
                <td>${escapeHTML(item.id)}</td>
                <td>${escapeHTML(item.namaJln)}</td>
                <td>${escapeHTML(item.jnsJln)}</td>
                <td>${escapeHTML(item.mskmntrn)}</td>
                <td>${escapeHTML(item.panjangM)}</td>
                <td>${escapeHTML(item.kapasitas)}</td>
                <td>${escapeHTML(item.perkerasan)}</td>
                <td>${escapeHTML(item.arah)}</td>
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
    const labelTematik = atributTematikAktif ? ` · Tematik: ${atributTematikAktif}` : "";

    if (totalCocok === 0) {
        setInfoTabel(`Menampilkan 0 dari ${semuaDataJalan.length} entri ruas jalan.`, "peringatan");
    } else if (!adaFilterAktif) {
        setInfoTabel(
            `Entri ${indeksAwal + 1}–${indeksAkhir} dari ${totalCocok} ruas jalan (total dataset: ${semuaDataJalan.length}).`,
            "info"
        );
    } else {
        setInfoTabel(
            `Entri ${indeksAwal + 1}–${indeksAkhir} dari ${totalCocok} ruas jalan terfilter (total dataset: ${semuaDataJalan.length})${labelTematik}.`,
            "info"
        );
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
}

[selectJnsJln, selectKapasitas, selectArah, selectPerkerasan].forEach((sel) => {
    sel?.addEventListener("change", () => {
        terapkanFilter();
    });
});

resetFilterAtributBtn?.addEventListener("click", () => {
    if (selectJnsJln) selectJnsJln.value = "";
    if (selectKapasitas) selectKapasitas.value = "";
    if (selectArah) selectArah.value = "";
    if (selectPerkerasan) selectPerkerasan.value = "";
    terapkanFilter();
});

if (tabelBody) {
    tabelBody.addEventListener("click", (event) => {
        const baris = event.target.closest("tr");
        if (!baris || !baris.dataset.id) return;

        const idDipilih = String(baris.dataset.id);
        idFiturAktif = idDipilih;

        tabelBody.querySelectorAll("tr").forEach((tr) => {
            tr.classList.toggle("aktif-baris", String(tr.dataset.id) === idDipilih);
        });

        const itemCocok = semuaDataJalan.find((d) => String(d.id) === idDipilih);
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
                })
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
                style: () => ({
                    color: WARNA_JALAN,
                    weight: 3,
                    opacity: 0.92
                }),
                onEachFeature: (feature, layer) => {
                    nomorUrut += 1;
                    const props = feature.properties || {};

                    const idNilai = bersihkanNilai(props.ID ?? props.id, String(nomorUrut));
                    const namaJln = bersihkanNilai(props.NAMA_JLN ?? props.nama_jln);
                    const jnsJln = bersihkanNilai(props.JNS_JLN ?? props.jns_jln);
                    const mskmntrn = bersihkanNilai(props.MSKMNTRN ?? props.mskmntrn);
                    const panjangM = bersihkanNilai(props.PANJANG_M ?? props.panjang_m);
                    const kapasitas = bersihkanNilai(props.KAPASITAS ?? props.kapasitas);
                    const perkerasan = bersihkanNilai(props.PERKERASAN ?? props.perkerasan);
                    const arah = formatArah(props.ARAH ?? props.arah);

                    layer.bindPopup(
                        `<div class="popup-jalan">` +
                            `<strong>${escapeHTML(namaJln)}</strong><br>` +
                            `ID: ${escapeHTML(idNilai)}<br>` +
                            `JNS_JLN: ${escapeHTML(jnsJln)}<br>` +
                            `MSKMNTRN: ${escapeHTML(mskmntrn)}<br>` +
                            `PANJANG_M: ${escapeHTML(panjangM)}<br>` +
                            `KAPASITAS: ${escapeHTML(kapasitas)}<br>` +
                            `PERKERASAN: ${escapeHTML(perkerasan)}<br>` +
                            `ARAH: ${escapeHTML(arah)}` +
                        `</div>`,
                        { maxWidth: 280 }
                    );

                    // Hit-layer tak terlihat dengan ketebalan lebih besar agar klik lebih responsif
                    const hitLayer = L.geoJSON(feature, {
                        pane: "paneHitJalan",
                        style: () => ({
                            color: "#000000",
                            weight: 14,
                            opacity: 0,
                            fillOpacity: 0
                        })
                    });

                    const itemData = {
                        id: idNilai,
                        namaJln,
                        jnsJln,
                        mskmntrn,
                        panjangM,
                        kapasitas,
                        perkerasan,
                        arah,
                        layer,
                        hitLayer,
                        teksCari: [
                            idNilai,
                            namaJln,
                            jnsJln,
                            mskmntrn,
                            panjangM,
                            kapasitas,
                            perkerasan,
                            arah
                        ].join(" ").toLowerCase()
                    };

                    const tanganiMouseOver = () => {
                        setStyleHighlight(layer);
                    };

                    const tanganiMouseOut = () => {
                        if (layer !== layerTerpilih) {
                            const cocok = dataTersaring.includes(itemData);
                            setStyleNormal(layer, cocok, getWarnaDasarItem(itemData));
                        }
                    };

                    const tanganiKlik = (event) => {
                        L.DomEvent.stopPropagation(event);
                        pilihLayerJalan(layer);

                        idFiturAktif = String(itemData.id);
                        if (!dataTersaring.some((d) => String(d.id) === idFiturAktif)) {
                            if (inputCariJalan) inputCariJalan.value = "";
                            if (selectJnsJln) selectJnsJln.value = "";
                            if (selectKapasitas) selectKapasitas.value = "";
                            if (selectArah) selectArah.value = "";
                            if (selectPerkerasan) selectPerkerasan.value = "";
                            dataTersaring = [...semuaDataJalan];
                            sinkronkanStyleLayerDenganFilter(new Set(dataTersaring));
                        }
                        const posisi = dataTersaring.findIndex((d) => String(d.id) === idFiturAktif);
                        if (posisi >= 0) {
                            halamanAktif = Math.floor(posisi / UKURAN_HALAMAN) + 1;
                        }
                        renderHalamanTabel();

                        const latlngKlik = event.latlng || (layer.getBounds && layer.getBounds().isValid() ? layer.getBounds().getCenter() : null);
                        if (latlngKlik) {
                            layer.openPopup(latlngKlik);
                        } else {
                            layer.openPopup();
                        }
                    };

                    layer.on("mouseover", tanganiMouseOver);
                    layer.on("mouseout", tanganiMouseOut);
                    layer.on("click", tanganiKlik);

                    hitLayer.eachLayer((hl) => {
                        hl.on("mouseover", tanganiMouseOver);
                        hl.on("mouseout", tanganiMouseOut);
                        hl.on("click", tanganiKlik);
                    });

                    layerJalan.addLayer(hitLayer);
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

            setStatus(`Sumber data: jalan_kotajogja.geojson (${semuaDataJalan.length} ruas jalan terhimpun).`, "sukses");
            terapkanFilter(inputCariJalan ? inputCariJalan.value : "");
        })
        .catch((err) => {
            console.error(err);
            setStatus(`Gagal memuat data/jalan_kotajogja.geojson. Jalankan melalui local server (bukan file://). Detail: ${err.message}`, "error");
            setInfoTabel("Data tabel tidak dapat ditampilkan karena berkas GeoJSON gagal dimuat.", "error");
        });
}

map.on("overlayadd", (event) => {
    if (event.layer === layerJalan) {
        sinkronkanStyleLayerDenganFilter(new Set(dataTersaring));
    }
});

muatBatasKelurahan("data/batas_kelurahan.geojson");
muatJalanGeoJSON("data/jalan_kotajogja.geojson");