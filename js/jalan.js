const UKURAN_HALAMAN = 250;
const WARNA_JALAN = "#e68b15";
const WARNA_JALAN_HOVER = "#fde047";
const WARNA_BATAS_KELURAHAN = "#dc2626";
const ZOOM_AWAL_MAKSIMAL = 16;
const KOORDINAT_AWAL = [-7.7956, 110.3695];
const ZOOM_AWAL = 14;

const map = L.map("map", {
    preferCanvas: true,
    maxZoom: 20
}).setView(KOORDINAT_AWAL, ZOOM_AWAL);

const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
});

const googleMaps = L.tileLayer("https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
    maxZoom: 20,
    attribution: "&copy; Google Maps"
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

// Legenda peta
const legendaControl = L.control({ position: "bottomleft" });
legendaControl.onAdd = function () {
    const div = L.DomUtil.create("div", "legenda-peta");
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
    `;
    L.DomEvent.disableClickPropagation(div);
    return div;
};
legendaControl.addTo(map);

const tabelBody = document.getElementById("tabel-jalan-body");
const statusData = document.getElementById("status-data");
const infoTabel = document.getElementById("info-tabel");
const inputCariJalan = document.getElementById("cari-jalan");
const tombolResetCari = document.getElementById("reset-cari-jalan");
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
    statusData.className = `status-peta ${tipe}`;
}

function setInfoTabel(pesan, tipe = "info") {
    if (!infoTabel) return;
    infoTabel.textContent = pesan;
    infoTabel.className = `status-peta ${tipe}`;
}

function setStyleNormal(layer) {
    if (layer && layer.setStyle) {
        layer.setStyle({ color: WARNA_JALAN, weight: 3, opacity: 0.92 });
    }
}

function setStyleHighlight(layer) {
    if (layer && layer.setStyle) {
        layer.setStyle({ color: WARNA_JALAN_HOVER, weight: 5, opacity: 1 });
    }
}

function pilihLayerJalan(layer) {
    if (layerTerpilih && layerTerpilih !== layer) {
        setStyleNormal(layerTerpilih);
    }
    layerTerpilih = layer || null;
    if (layerTerpilih) {
        setStyleHighlight(layerTerpilih);
    }
}

function lepaskanPilihanJalan() {
    if (layerTerpilih) {
        setStyleNormal(layerTerpilih);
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
    document.getElementById("peta")?.scrollIntoView({ behavior: "smooth", block: "start" });

    setTimeout(() => {
        if (layer.getBounds && layer.getBounds().isValid()) {
            map.fitBounds(layer.getBounds(), { padding: [30, 30], maxZoom: 17 });
        } else if (layer.getLatLng) {
            map.setView(layer.getLatLng(), Math.max(map.getZoom(), 16));
        }
        layer.openPopup();
    }, 300);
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
        trKosong.innerHTML = `<td colspan="8">Tidak ada ruas jalan yang cocok dengan kata kunci.</td>`;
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

    if (totalCocok === 0) {
        setInfoTabel(`Menampilkan 0 dari ${semuaDataJalan.length} ruas jalan.`, "peringatan");
    } else {
        setInfoTabel(
            `Menampilkan baris ${indeksAwal + 1}–${indeksAkhir} dari ${totalCocok} ruas jalan cocok (total dataset: ${semuaDataJalan.length}).`,
            "info"
        );
    }
}

function terapkanFilter(kataKunci) {
    const q = String(kataKunci || "").trim().toLowerCase();

    if (!q) {
        dataTersaring = [...semuaDataJalan];
    } else {
        dataTersaring = semuaDataJalan.filter((item) => item.teksCari.includes(q));
    }

    halamanAktif = 1;
    renderHalamanTabel();
}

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
                style: () => ({
                    color: WARNA_BATAS_KELURAHAN,
                    weight: 2,
                    dashArray: "6 4",
                    fillColor: "#ef4444",
                    fillOpacity: 0.06
                }),
                onEachFeature: (feature, layer) => {
                    const props = feature.properties || {};
                    const namaKelurahan = bersihkanNilai(props.NAMOBJ ?? props.namobj, "Kelurahan");
                    const namaKemantren = bersihkanNilai(props.WADMKC ?? props.wadmkc, "-");

                    layer.bindPopup(
                        `<div class="popup-jalan">` +
                            `<strong>${escapeHTML(namaKelurahan)}</strong><br>` +
                            `Kemantren: ${escapeHTML(namaKemantren)}` +
                        `</div>`,
                        { maxWidth: 260 }
                    );
                }
            });

            kelurahanLayer.addTo(layerBatasKelurahan);
            if (kelurahanLayer.bringToBack) {
                kelurahanLayer.bringToBack();
            }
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

                    layer.on("mouseover", () => {
                        setStyleHighlight(layer);
                    });

                    layer.on("mouseout", () => {
                        if (layer !== layerTerpilih) {
                            setStyleNormal(layer);
                        }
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

                    layer.on("click", (event) => {
                        L.DomEvent.stopPropagation(event);
                        pilihLayerJalan(layer);

                        idFiturAktif = String(itemData.id);
                        if (!dataTersaring.some((d) => String(d.id) === idFiturAktif)) {
                            if (inputCariJalan) inputCariJalan.value = "";
                            dataTersaring = [...semuaDataJalan];
                        }
                        const posisi = dataTersaring.findIndex((d) => String(d.id) === idFiturAktif);
                        if (posisi >= 0) {
                            halamanAktif = Math.floor(posisi / UKURAN_HALAMAN) + 1;
                        }
                        renderHalamanTabel();
                    });

                    semuaDataJalan.push(itemData);
                }
            });

            geoLayer.addTo(layerJalan);
            if (geoLayer.bringToFront) {
                geoLayer.bringToFront();
            }

            if (geoLayer.getBounds && geoLayer.getBounds().isValid()) {
                boundsJalanTerakhir = geoLayer.getBounds();
                map.fitBounds(boundsJalanTerakhir, {
                    padding: [20, 20],
                    maxZoom: ZOOM_AWAL_MAKSIMAL
                });
            }

            setStatus(`Berhasil memuat ${semuaDataJalan.length} ruas jalan dari data/jalan_kotajogja.geojson.`, "sukses");
            terapkanFilter(inputCariJalan ? inputCariJalan.value : "");
        })
        .catch((err) => {
            console.error(err);
            setStatus(`Gagal memuat data/jalan_kotajogja.geojson. Jalankan melalui local server (bukan file://). Detail: ${err.message}`, "error");
            setInfoTabel("Data tabel tidak dapat ditampilkan karena GeoJSON gagal dimuat.", "error");
        });
}

map.on("overlayadd", (event) => {
    if (event.layer === layerBatasKelurahan) {
        layerBatasKelurahan.eachLayer((l) => {
            if (l.bringToBack) l.bringToBack();
        });
    }
    if (event.layer === layerJalan) {
        layerJalan.eachLayer((l) => {
            if (l.bringToFront) l.bringToFront();
        });
    }
});

muatBatasKelurahan("data/batas_kelurahan.geojson");
muatJalanGeoJSON("data/jalan_kotajogja.geojson");