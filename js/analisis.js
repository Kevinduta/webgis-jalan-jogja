// Analisis per kelurahan. Ruas dimasukkan ke kelurahan tempat titik tengahnya berada.
const panelAnalisis = document.getElementById("panel-analisis");
const selectMetrik = document.getElementById("metrik");
const hasilAnalisis = document.getElementById("hasil-analisis");
map.createPane("paneAnalisis").style.zIndex = 390;
const layerAnalisis = L.layerGroup().addTo(map);
let wilayah = null;
let baris = [];
let praStatus = "belum"; // belum | jalan | selesai

function siapkanWilayah() {
    wilayah ??= daftarKelurahanLayer.map(({ feature }) => ({
        feature,
        nama: feature.properties.NAMOBJ,
        kemantren: feature.properties.WADMKC,
        bbox: turf.bbox(feature),
        luas: turf.area(feature) / 1e6
    }));
}

function cariWilayah(item) {
    if (item.wilayah !== undefined) return item.wilayah;
    const f = item.layer.feature;
    const g = f.geometry;
    const garis = turf.lineString(g.type === "MultiLineString" ? g.coordinates.flat() : g.coordinates);
    item.km = turf.length(f);
    const tengah = turf.along(garis, turf.length(garis) / 2);
    const [x, y] = tengah.geometry.coordinates;
    item.wilayah = wilayah.find(({ bbox: b, feature }) =>
        x >= b[0] && y >= b[1] && x <= b[2] && y <= b[3] &&
        turf.booleanPointInPolygon(tengah, feature)) ?? null;
    return item.wilayah;
}

// Penentuan kelurahan per ruas dikerjakan bertahap di latar belakang
// (potongan ~12 ms) sehingga UI tidak membeku dan hasilnya sudah siap saat panel dibuka.
function praHitungWilayah() {
    if (praStatus !== "belum" || !daftarKelurahanLayer.length || !semuaDataJalan.length) return;
    praStatus = "jalan";
    siapkanWilayah();
    let i = 0;
    const lanjut = () => {
        const batas = performance.now() + 12;
        while (i < semuaDataJalan.length && performance.now() < batas) cariWilayah(semuaDataJalan[i++]);
        if (i < semuaDataJalan.length) {
            if (panelAnalisis.open) hasilAnalisis.textContent = `Menyiapkan analisis… ${Math.round((i / semuaDataJalan.length) * 100)}%`;
            setTimeout(lanjut, 0);
        } else {
            praStatus = "selesai";
            jalankanAnalisis();
        }
    };
    setTimeout(lanjut, 0);
}

function jalankanAnalisis() {
    layerAnalisis.clearLayers();
    if (!panelAnalisis.open) return;
    if (!daftarKelurahanLayer.length || !semuaDataJalan.length) {
        hasilAnalisis.textContent = "Data masih dimuat. Hasil muncul otomatis setelah selesai.";
        return;
    }
    if (praStatus !== "selesai") {
        hasilAnalisis.textContent = "Menyiapkan analisis…";
        praHitungWilayah();
        return;
    }
    const rekap = new Map(wilayah.map((w) => [w, { w, jumlah: 0, km: 0, kmMobil: 0, kosong: 0 }]));
    let luar = 0;
    dataTersaring.forEach((item) => {
        const r = rekap.get(cariWilayah(item));
        if (!r) { luar += 1; return; }
        r.jumlah += 1;
        r.km += item.km;
        if (item.kapasitas === "Mobil") r.kmMobil += item.km;
        if (item.namaJln === "-") r.kosong += 1;
    });
    const m = selectMetrik.value;
    baris = [...rekap.values()].filter((r) => r.jumlah).map((r) => ({
        ...r,
        kepadatan: r.km / r.w.luas,
        mobil: (r.kmMobil / r.km) * 100 || 0,
        tanpaNama: (r.kosong / r.jumlah) * 100
    })).sort((a, b) => b[m] - a[m]);

    const maks = baris[0]?.[m] || 1;
    const angka = (v) => v.toLocaleString("id-ID", { maximumFractionDigits: 1 });
    baris.forEach((r) => {
        L.geoJSON(r.w.feature, {
            pane: "paneAnalisis",
            interactive: false,
            style: { stroke: false, fillColor: "#0b6e99", fillOpacity: 0.08 + 0.6 * (r[m] / maks) }
        }).addTo(layerAnalisis);
    });
    hasilAnalisis.innerHTML = baris.map((r, i) =>
        `<button type="button" class="baris-analisis" data-i="${i}" style="--porsi:${(r[m] / maks) * 100}%">` +
        `<span>${escapeHTML(r.w.nama)}</span><b>${angka(r[m])}</b></button>`
    ).join("") + (luar ? `<p>${luar} ruas berada di luar batas kelurahan.</p>` : "");
}

hasilAnalisis.addEventListener("click", (e) => {
    const tombol = e.target.closest(".baris-analisis");
    if (tombol) map.fitBounds(L.geoJSON(baris[tombol.dataset.i].w.feature).getBounds());
});
panelAnalisis.addEventListener("toggle", jalankanAnalisis);
selectMetrik.addEventListener("change", jalankanAnalisis);
document.addEventListener("filterberubah", jalankanAnalisis);
document.addEventListener("datasiap", () => {
    if (daftarKelurahanLayer.length && semuaDataJalan.length) praHitungWilayah();
    else if (panelAnalisis.open) jalankanAnalisis();
});

document.getElementById("unduh-csv").addEventListener("click", () => {
    if (!baris.length) return;
    const isi = ["kelurahan,kemantren,jumlah_ruas,panjang_km,kepadatan_km_per_km2,persen_akses_mobil,persen_tanpa_nama"]
        .concat(baris.map((r) => [r.w.nama, r.w.kemantren, r.jumlah, r.km.toFixed(3),
            r.kepadatan.toFixed(2), r.mobil.toFixed(1), r.tanpaNama.toFixed(1)].join(",")))
        .join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([isi], { type: "text/csv" }));
    a.download = "analisis_kelurahan.csv";
    a.click();
    URL.revokeObjectURL(a.href);
});
