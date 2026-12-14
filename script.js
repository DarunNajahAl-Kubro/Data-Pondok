// ==========================================
// 1. VARIABEL GLOBAL & PENYIMPAN DATA REAL-TIME
// ==========================================
let dataPSB = [];
let dataSantriAktif = [];
let unsubPSB = null;
let unsubSantri = null;

// Fungsi keamanan agar karakter khusus pada input nama/alamat tidak merusak HTML
function escapeHTML(teks) {
  if (!teks) return "-";
  return String(teks)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Ubah awalan 08xxx menjadi 628xxx agar link WhatsApp langsung terbuka
function formatNomorWA(nomor) {
  if (!nomor) return "";
  let bersih = String(nomor).replace(/\D/g, "");
  if (bersih.startsWith("0")) {
    bersih = "62" + bersih.slice(1);
  }
  return bersih;
}

function cekDataKosong(santri) {
  const kosong = [];
  const belumDiisi = (nilai) => !nilai || String(nilai).trim() === "" || String(nilai).trim() === "-";
  
  if (belumDiisi(santri.nik)) kosong.push("NIK/NISN");
  if (belumDiisi(santri.tanggal_lahir)) kosong.push("Tanggal Lahir");
  if (belumDiisi(santri.kelas)) kosong.push("Kelas");
  if (belumDiisi(santri.kamar)) kosong.push("Kamar");
  if (belumDiisi(santri.alamat)) kosong.push("Alamat");
  if (belumDiisi(santri.nama_wali)) kosong.push("Nama Wali");
  if (belumDiisi(santri.no_wa_wali)) kosong.push("NO WA Wali");

  return kosong;
}

// ==========================================
// 2. SISTEM LOGIN & KEAMANAN SESI ADMIN
// ==========================================
auth.onAuthStateChanged((user) => {
  const loginScreen = document.getElementById("login-screen");
  const dashboardScreen = document.getElementById("dashboard-screen");
  const labelEmail = document.getElementById("admin-email-label");

  if (user) {
    // Jika admin sudah login, tampilkan dashboard dan mulai tarik data
    loginScreen.hidden = true;
    dashboardScreen.hidden = false;
    if (labelEmail) labelEmail.textContent = user.email;
    mulaiPantauDatabase();
  } else {
    // Jika belum login / sudah logout, kembalikan ke layar login
    loginScreen.hidden = false;
    dashboardScreen.hidden = true;
    hentikanPantauDatabase();
  }
});

async function prosesLogin(event) {
  event.preventDefault();
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  const errorBox = document.getElementById("login-error");
  const btnLogin = document.getElementById("btn-login");

  errorBox.hidden = true;
  btnLogin.disabled = true;
  btnLogin.textContent = "Memeriksa akun...";

  try {
    await auth.signInWithEmailAndPassword(email, password);
    document.getElementById("form-login").reset();
  } catch (error) {
    errorBox.hidden = false;
    if (error.code === "auth/invalid-credential" || error.code === "auth/wrong-password" || error.code === "auth/user-not-found") {
      errorBox.textContent = "Email atau kata sandi admin salah.";
    } else if (error.code === "auth/too-many-requests") {
      errorBox.textContent = "Terlalu banyak percobaan gagal. Tunggu beberapa saat.";
    } else {
      errorBox.textContent = "Gagal masuk: " + error.message;
    }
  } finally {
    btnLogin.disabled = false;
    btnLogin.textContent = "Masuk Ke Sistem";
  }
}

function prosesLogout() {
  if (confirm("Keluar dari portal Data Pondok?")) {
    auth.signOut();
  }
}

// ==========================================
// 3. PANTAU DATABASE FIRESTORE (REAL-TIME)
// ==========================================
function mulaiPantauDatabase() {
  // Pantau koleksi 'calon_santri' (Kiriman dari Darun Najah Apps)
  unsubPSB = db
    .collection("calon_santri")
    .orderBy("waktu_daftar", "desc")
    .onSnapshot(
      (snapshot) => {
        dataPSB = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data()
        }));
        perbaruiStatistik();
        renderDaftarPSB();
      },
      (err) => {
        console.error("Gagal memuat antrean PSB:", err);
      }
    );

  // Pantau koleksi 'santri_aktif'
  unsubSantri = db
    .collection("santri_aktif")
    .orderBy("tanggal_diterima", "desc")
    .onSnapshot(
      (snapshot) => {
        dataSantriAktif = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data()
        }));
        perbaruiStatistik();
        renderDaftarSantri();
      },
      (err) => {
        console.error("Gagal memuat santri aktif:", err);
      }
    );
}

function hentikanPantauDatabase() {
  if (unsubPSB) unsubPSB();
  if (unsubSantri) unsubSantri();
  dataPSB = [];
  dataSantriAktif = [];
}

function perbaruiStatistik() {
  const jumlahAntrean = dataPSB.filter((item) => item.status_verifikasi === "Menunggu Verifikasi").length;
  const jumlahDiterima = dataPSB.filter((item) => item.status_verifikasi === "Diterima").length;

  document.getElementById("stat-antrean").textContent = jumlahAntrean;
  document.getElementById("stat-diterima").textContent = jumlahDiterima;
  document.getElementById("stat-aktif").textContent = dataSantriAktif.length;
}

// ==========================================
// 4. NAVIGASI TAB & RENDER DAFTAR PSB
// ==========================================
function gantiTab(namaTab) {
  const tabPsb = document.getElementById("tab-psb");
  const tabSantri = document.getElementById("tab-santri");
  const panelPsb = document.getElementById("panel-psb");
  const panelSantri = document.getElementById("panel-santri");

  if (namaTab === "psb") {
    tabPsb.classList.add("active");
    tabSantri.classList.remove("active");
    panelPsb.hidden = false;
    panelSantri.hidden = true;
  } else {
    tabSantri.classList.add("active");
    tabPsb.classList.remove("active");
    panelSantri.hidden = false;
    panelPsb.hidden = true;
  }
}

function renderDaftarPSB() {
  const wadah = document.getElementById("list-psb");
  const kataKunci = document.getElementById("cari-psb").value.toLowerCase().trim();
  const filterStatus = document.getElementById("filter-status-psb").value;

  const hasil = dataPSB.filter((item) => {
    const cocokStatus = filterStatus === "semua" || item.status_verifikasi === filterStatus;
    const cocokTeks =
      (item.nama || "").toLowerCase().includes(kataKunci) ||
      (item.asal_sekolah || "").toLowerCase().includes(kataKunci) ||
      (item.id_registrasi || item.id).toLowerCase().includes(kataKunci);
    return cocokStatus && cocokTeks;
  });

  if (hasil.length === 0) {
    wadah.innerHTML = `<p class="empty-state">Tidak ada data pendaftar PSB yang sesuai.</p>`;
    return;
  }

  wadah.innerHTML = hasil
    .map((item) => {
      const sudahDiterima = item.status_verifikasi === "Diterima";
      const badgeClass = sudahDiterima ? "badge-ok" : "badge-pending";
      const waWali = formatNomorWA(item.no_wa_wali);
      const teksKonfirmasiWA = encodeURIComponent(
        `Assalamu'alaikum Wr. Wb. Bapak/Ibu *${item.nama_wali}*,\n\nKami dari Panitia PSB *Pondok Pesantren Darun Najah Al-Kubro* menginformasikan bahwa pendaftaran ananda *${item.nama}* (ID: ${item.id_registrasi || item.id}) telah kami terima dan terverifikasi.\n\nSilakan menghubungi pengurus untuk jadwal sowan dan penyerahan berkas fisik. Terima kasih.`
      );

      return `
        <article class="santri-card">
          <div class="santri-header">
            <div>
              <h4>${escapeHTML(item.nama)}</h4>
              <span class="santri-id">ID: ${escapeHTML(item.id_registrasi || item.id)}</span>
            </div>
            <span class="badge ${badgeClass}">${escapeHTML(item.status_verifikasi)}</span>
          </div>

          <div class="santri-meta">
            <div>NIK/NISN: <strong>${escapeHTML(item.nik)}</strong></div>
            <div>JK / Tgl Lahir: <strong>${escapeHTML(item.jenis_kelamin)}, ${escapeHTML(item.tanggal_lahir)}</strong></div>
            <div>Asal Sekolah: <strong>${escapeHTML(item.asal_sekolah)}</strong></div>
            <div>Program: <strong>${escapeHTML(item.program)}</strong></div>
            <div>Alamat: <strong>${escapeHTML(item.alamat)}</strong></div>
            <div>Wali: <strong>${escapeHTML(item.nama_wali)} (${escapeHTML(item.no_wa_wali)})</strong></div>
          </div>

          <div class="card-actions">
            ${
              !sudahDiterima
                ? `<button type="button" class="btn-aksi btn-terima" onclick="terimaCalonSantri('${item.id}')">✓ Terima & Masukkan ke Santri Aktif</button>`
                : ""
            }
            ${
              waWali
                ? `<a href="https://wa.me/${waWali}?text=${teksKonfirmasiWA}" target="_blank" class="btn-aksi btn-wa">Hubungi Wali (WA)</a>`
                : ""
            }
            <button type="button" class="btn-aksi btn-hapus" onclick="hapusData('calon_santri', '${item.id}')">Hapus</button>
          </div>
        </article>
      `;
    })
    .join("");
}

// ==========================================
// 5. VERIFIKASI TERIMA SANTRI, EDIT & SANTRI AKTIF
// ==========================================
async function terimaCalonSantri(idDokumen) {
  const kandidat = dataPSB.find((item) => item.id === idDokumen);
  if (!kandidat) return;

  if (!confirm(`Terima "${kandidat.nama}" dan salin datanya ke Database Santri Aktif?`)) {
    return;
  }

  try {
    // 1. Ubah status di antrean PSB menjadi Diterima
    await db.collection("calon_santri").doc(idDokumen).update({
      status_verifikasi: "Diterima"
    });

    // 2. Salin biodata ke koleksi resmi 'santri_aktif'
    await db.collection("santri_aktif").doc(idDokumen).set({
      id_santri: kandidat.id_registrasi || idDokumen,
      nama: kandidat.nama,
      nik: kandidat.nik,
      jenis_kelamin: kandidat.jenis_kelamin,
      tanggal_lahir: kandidat.tanggal_lahir,
      asal_sekolah: kandidat.asal_sekolah || "-",
      alamat: kandidat.alamat,
      program: kandidat.program,
      kelas: "-",
      kamar: "-",
      nama_wali: kandidat.nama_wali,
      no_wa_wali: kandidat.no_wa_wali,
      status_santri: "Aktif",
      tanggal_diterima: new Date().toISOString()
    });

    alert(`Berhasil! ${kandidat.nama} sekarang resmi tercatat di Database Santri Aktif.`);
  } catch (err) {
    alert("Terjadi kesalahan saat memverifikasi: " + err.message);
  }
}

function toggleFormManual() {
  const box = document.getElementById("box-form-manual");
  box.hidden = !box.hidden;
}

async function simpanSantriManual(event) {
  event.preventDefault();
  const btnSubmit = event.target.querySelector('button[type="submit"]');
  if (btnSubmit.disabled) return;

  const idBaru = "PPDN-" + Date.now();

  const dataBaru = {
    id_santri: idBaru,
    nama: document.getElementById("man-nama").value.trim(),
    nik: document.getElementById("man-nik").value.trim(),
    jenis_kelamin: document.getElementById("man-jk").value,
    tanggal_lahir: document.getElementById("man-tgl").value,
    asal_sekolah: "-",
    program: document.getElementById("man-program").value,
    kelas: document.getElementById("man-kelas").value.trim() || "-",
    kamar: document.getElementById("man-kamar").value.trim() || "-",
    alamat: document.getElementById("man-alamat").value.trim(),
    nama_wali: document.getElementById("man-wali").value.trim(),
    no_wa_wali: document.getElementById("man-wa").value.trim(),
    status_santri: "Aktif",
    tanggal_diterima: new Date().toISOString()
  };

  // Peringatan Data Kosong
  const dataKosong = cekDataKosong(dataBaru);
  if (dataKosong.length > 0) {
    const pesan = 
      `⚠️ Perhatian! Ada ${dataKosong.length} data yang belum diisi:\n` +
      `• ${dataKosong.join(", ")}\n\n` +
      `Tetap simpan dulu dan lengkapi nanti lewat tombol Edit?`;

    if (!confirm(pesan)) return;
  }

  btnSubmit.disabled = true;
  btnSubmit.textContent = "Menyimpan...";

  try {
    await db.collection("santri_aktif").doc(idBaru).set(dataBaru);
    document.getElementById("form-santri-manual").reset();
    document.getElementById("box-form-manual").hidden = true;
    alert("Data santri berhasil ditambahkan ke database.");
  } catch (err) {
    alert("Gagal menyimpan data: " + err.message);
  } finally {
    btnSubmit.disabled = false;
    btnSubmit.textContent = "Simpan Ke Database";
  }
}

function bukaModalEdit(idDokumen) {
  const santri = dataSantriAktif.find((item) => item.id === idDokumen);
  if (!santri) return;

  document.getElementById("edit-doc-id").value = santri.id;
  document.getElementById("edit-nama").value = santri.nama || "";
  document.getElementById("edit-nik").value = santri.nik || "";
  document.getElementById("edit-jk").value = santri.jenis_kelamin || "Laki-laki";
  document.getElementById("edit-tgl").value = santri.tanggal_lahir || "";
  document.getElementById("edit-program").value = santri.program || "Mukim + MA Darun Najah";
  document.getElementById("edit-status").value = santri.status_santri || "Aktif";
  document.getElementById("edit-kelas").value = santri.kelas && santri.kelas !== "-" ? santri.kelas : "";
  document.getElementById("edit-kamar").value = santri.kamar && santri.kamar !== "-" ? santri.kamar : "";
  document.getElementById("edit-alamat").value = santri.alamat || "";
  document.getElementById("edit-wali").value = santri.nama_wali || "";
  document.getElementById("edit-wa").value = santri.no_wa_wali || "";

  document.getElementById("modal-edit-santri").hidden = false;
}

function tutupModalEdit() {
  document.getElementById("modal-edit-santri").hidden = true;
}

async function simpanEditSantri(event) {
  event.preventDefault();
  const idDokumen = document.getElementById("edit-doc-id").value;
  const btnSimpan = document.getElementById("btn-simpan-edit");

  const pembaruan = {
    nama: document.getElementById("edit-nama").value.trim(),
    nik: document.getElementById("edit-nik").value.trim(),
    jenis_kelamin: document.getElementById("edit-jk").value,
    tanggal_lahir: document.getElementById("edit-tgl").value,
    program: document.getElementById("edit-program").value,
    status_santri: document.getElementById("edit-status").value,
    kelas: document.getElementById("edit-kelas").value.trim() || "-",
    kamar: document.getElementById("edit-kamar").value.trim() || "-",
    alamat: document.getElementById("edit-alamat").value.trim(),
    nama_wali: document.getElementById("edit-wali").value.trim(),
    no_wa_wali: document.getElementById("edit-wa").value.trim()
  };

  // pengingat data kosong
  const dataKosong = cekDataKosong(pembaruan);
  if (dataKosong.length > 0) {
    const pesan = 
      `⚠️ Masih ada ${dataKosong.length} data yang kosong:\n` +
      `• ${dataKosong.join(", ")}\n\n` +
      `Tetap simpan perubahan ini?`;

    if (!confirm(pesan)) return;
  }

  btnSimpan.disabled = true;
  btnSimpan.textContent = "Menyimpan...";

  try {
    await db.collection("santri_aktif").doc(idDokumen).update(pembaruan);
    tutupModalEdit();
  } catch (err) {
    alert("Gagal memperbarui data: " + err.message);
  } finally {
    btnSimpan.disabled = false;
    btnSimpan.textContent = "Simpan Perubahan";
  }
}

function renderDaftarSantri() {
  const wadah = document.getElementById("list-santri");
  const kataKunci = document.getElementById("cari-santri").value.toLowerCase().trim();

  const hasil = dataSantriAktif.filter((item) => {
    return (
      (item.nama || "").toLowerCase().includes(kataKunci) ||
      (item.alamat || "").toLowerCase().includes(kataKunci) ||
      (item.program || "").toLowerCase().includes(kataKunci) ||
      (item.kelas || "").toLowerCase().includes(kataKunci) ||
      (item.kamar || "").toLowerCase().includes(kataKunci)
    );
  });

  if (hasil.length === 0) {
    wadah.innerHTML = `<p class="empty-state">Belum ada data santri aktif yang sesuai.</p>`;
    return;
  }

  wadah.innerHTML = hasil
    .map((item) => {
      const waWali = formatNomorWA(item.no_wa_wali);
      const statusLabel = item.status_santri || "Aktif";
      const badgeClass = statusLabel === "Aktif" ? "badge-ok" : "badge-pending";

      // Cek kelengkapan Data
      const dataKosong = cekDataKosong(item);
      const badgePeringatan = 
        dataKosong.length > 0
        ? `<span class="badge-warning">⚠️ ${dataKosong.length} Data Kosong</span>`
        : "";
      const catatanKosong =
        dataKosong.length > 0
        ? `<div class="missing-note">⚠️ Belum dilengkapi: <strong>${escapeHTML(dataKosong.join(", "))}</strong></div>`
        : "";

      return `
        <article class="santri-card">
          <div class="santri-header">
            <div>
              <h4>${escapeHTML(item.nama)}</h4>
              <span class="santri-id">ID: ${escapeHTML(item.id_santri || item.id)}</span>
            </div>
            <div class="badge-group">
              ${badgePeringatan}
              <span class="badge ${badgeClass}">${escapeHTML(statusLabel)}</span>
            </div>
          </div>

          <div class="santri-meta">
            <div>NIK/NISN: <strong>${escapeHTML(item.nik)}</strong></div>
            <div>JK / Tgl Lahir: <strong>${escapeHTML(item.jenis_kelamin)}, ${escapeHTML(item.tanggal_lahir)}</strong></div>
            <div>Unit / Program: <strong>${escapeHTML(item.program)}</strong></div>
            <div>Kelas / Kamar: <strong>${escapeHTML(item.kelas || "-")} • ${escapeHTML(item.kamar || "-")}</strong></div>
            <div>Alamat: <strong>${escapeHTML(item.alamat)}</strong></div>
            <div>Wali: <strong>${escapeHTML(item.nama_wali)} (${escapeHTML(item.no_wa_wali)})</strong></div>
          </div>

          ${catatanKosong}

          <div class="card-actions">
            <button type="button" class="btn-aksi btn-edit" onclick="bukaModalEdit('${item.id}')">✎ Edit Biodata</button>
            ${
              waWali
                ? `<a href="https://wa.me/${waWali}" target="_blank" class="btn-aksi btn-wa">Chat Wali (WA)</a>`
                : ""
            }
            <button type="button" class="btn-aksi btn-hapus" onclick="hapusData('santri_aktif', '${item.id}')">Hapus</button>
          </div>
        </article>
      `;
    })
    .join("");
}

async function hapusData(koleksi, idDokumen) {
  const sumber = koleksi === "santri_aktif" ? dataSantriAktif : dataPSB;
  const target = sumber.find((item) => item.id === idDokumen);
  const nama = target ? target.nama : "data ini"

  if (!confirm(`Yakin ingin menghapus data "${nama}" secara permanen?`)) {
    return;
  }
  try {
    await db.collection(koleksi).doc(idDokumen).delete();
  } catch (err) {
    alert("Gagal menghapus data: " + err.message);
  }
}