# Deployment ke Supabase dan AWS EC2

Alur akhirnya: browser ke Nginx (HTTPS), Nginx ke FastAPI, FastAPI ke Supabase.

Yang perlu disiapkan: akun Supabase, akun AWS, satu domain, dan MAP_KEY NASA FIRMS. Let's Encrypt menolak alamat bawaan `amazonaws.com`, jadi domain wajib ada. Subdomain gratis seperti DuckDNS bisa dipakai.

## 1. Supabase

1. Buat proyek baru. Pilih region yang dekat dengan server EC2. Simpan kata sandi database.
2. Buka **SQL Editor**. Jalankan `supabase/migrations/20261229000001_schema.sql`, lalu `20261229000002_supabase_auth_rls.sql`. Urutannya penting.
3. Klik **Connect**, pilih **Session pooler**, salin alamatnya. Koneksi langsung memakai IPv6, sedangkan session pooler memakai IPv4.
4. Buka pengaturan **API Keys**. Salin publishable key dan secret key.
5. Buka **Authentication**, buat pengguna untuk diri sendiri. Matikan pendaftaran umum bila hanya tim yang boleh masuk.
6. Jadikan akun itu admin lewat SQL Editor:

```sql
update public.users set role_id = 3 where email = 'email-kamu@contoh.id';
```

RLS aktif di semua tabel. Pengunjung hanya bisa membaca data publik. Tabel akun, laporan, dan log tertutup.

## 2. EC2

1. Buat instance **Ubuntu Server 24.04 LTS**, tipe `t3.small` (2 GB), disk 20 GB gp3.
2. Isi security group seperti ini:

| Port | Sumber | Guna |
|---|---|---|
| 22 | IP kamu saja (**My IP**) | SSH |
| 80 | 0.0.0.0/0 | Pengalihan ke HTTPS dan verifikasi sertifikat |
| 443 | 0.0.0.0/0 | Aplikasi |

Jangan buka port 5432 dan 8000. Database ada di Supabase, dan FastAPI hanya bisa dijangkau Nginx.

3. Pasang **Elastic IP**, lalu arahkan A record domain ke IP itu.
4. Di metadata options, pilih IMDSv2 dan hop limit 2. Halaman System Monitoring memakainya untuk membaca status instance dari dalam container.

EC2, disk, dan Elastic IP memakai kredit atau ditagih. Pasang AWS Budgets sejak awal. Matikan instance saat tidak dipakai.

## 3. Pasang aplikasi

Dari laptop:

```bash
scp -i kunci.pem FireGuard_Platform.zip ubuntu@IP_SERVER:~
ssh -i kunci.pem ubuntu@IP_SERVER
```

Di server:

```bash
sudo apt-get update && sudo apt-get install -y unzip
unzip FireGuard_Platform.zip && cd FireGuard_Platform
sudo bash infra/scripts/setup-server.sh
exit
```

Masuk lagi lewat SSH, lalu isi dua berkas rahasia:

```bash
cd FireGuard_Platform
cp backend/.env.example backend/.env && nano backend/.env
cp infra/.env.example infra/.env && nano infra/.env
bash infra/scripts/deploy.sh
bash infra/scripts/certificate.sh
```

Penyalaan pertama memindahkan data Colab ke Supabase. Proses ini bisa beberapa menit. Buka `https://DOMAIN` setelah sertifikat terbit.

## 4. Periksa hasilnya

```bash
docker compose --env-file infra/.env ps                 # backend dan web berstatus healthy
curl https://DOMAIN/api/health                          # {"status":"ok","database":"online"}
docker compose --env-file infra/.env logs -f backend    # log aplikasi
```

Buka halaman **System Monitoring**. Supabase, EC2, database, dan WebSocket harus berstatus Online.

## 5. Perawatan

| Kebutuhan | Cara |
|---|---|
| Memperbarui aplikasi | Salin versi baru, lalu `bash infra/scripts/deploy.sh` |
| Mengubah tampilan | `cd frontend && npm ci && npm run build`, lalu deploy |
| Sertifikat | Certbot memeriksa tiap 12 jam. Nginx memuat sertifikat baru sendiri |
| Log | Maksimal 5 berkas, 10 MB per container |
| Server mati lalu hidup | Semua container menyala lagi sendiri (`unless-stopped`) |
| Hotspot lama | Terhapus setelah 30 hari, atur di `HOTSPOT_RETENTION_DAYS` |

## Masalah umum

| Gejala | Penyebab dan perbaikan |
|---|---|
| Backend tidak healthy, log menyebut koneksi database | Alamat masih direct connection, atau karakter khusus kata sandi belum diubah ke bentuk URL |
| Certbot gagal | Domain belum mengarah ke Elastic IP, atau port 80 tertutup |
| Tidak bisa SSH | IP rumah berubah. Perbarui aturan port 22 |
| Masuk berhasil tetapi menu admin tidak muncul | `role_id` belum diubah menjadi 3 |
| Laporan gagal tersimpan | `SUPABASE_SERVICE_ROLE_KEY` kosong atau salah |

Secret key hanya ada di `backend/.env` pada server. Berkas itu tidak ikut masuk ke image Docker maupun ke frontend.
