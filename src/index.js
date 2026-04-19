const { execFile } = require("node:child_process");
const ffmpegStatic = require("ffmpeg-static");
const https = require("node:https");
const fs = require("node:fs");
const path = require("node:path");

const youtubeUrls = require("./youtubeUrls");

const pathDownload = "./download";
const pathVideos = `${pathDownload}/videos`;
const pathAudios = `${pathDownload}/audios`;
const ytDlpBin = path.resolve("./bin/yt-dlp.exe");

const isAudio = false;
const outputPath = isAudio ? pathAudios : pathVideos;

function createFolder(nameFolder) {
  fs.mkdirSync(nameFolder, { recursive: true });
}

function dateCurrentFormat() {
  return new Intl.DateTimeFormat("pt-BR", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour12: false,
  })
    .format(new Date())
    .replaceAll("/", "-");
}

function downloadFile(url, dest) {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    const request = (reqUrl) => {
      https.get(reqUrl, (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          request(res.headers.location);
          return;
        }
        res.pipe(file);
        file.on("finish", () => file.close(resolve));
      }).on("error", (err) => {
        fs.unlink(dest, () => {});
        reject(err);
      });
    };
    request(url);
  });
}

async function ensureYtDlp() {
  if (fs.existsSync(ytDlpBin)) return;

  createFolder("./bin");
  console.log("Baixando yt-dlp.exe...");
  await downloadFile(
    "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe",
    ytDlpBin
  );
  console.log("yt-dlp.exe baixado com sucesso.\n");
}

function runYtDlp(args) {
  return new Promise((resolve, reject) => {
    execFile(ytDlpBin, args, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(stderr || error.message));
      } else {
        resolve(stdout);
      }
    });
  });
}

async function downloadVideos() {
  await ensureYtDlp();

  createFolder(pathDownload);
  createFolder(pathVideos);
  createFolder(pathAudios);

  const folderPath = `${outputPath}/${dateCurrentFormat()}`;
  createFolder(folderPath);

  console.log(`\n======== Start download videos ========\n`);

  try {
    for (const youtubeUrl of youtubeUrls) {
      console.log(`========> downloading "${youtubeUrl}"`);

      const format = isAudio
        ? "bestaudio[ext=m4a]/bestaudio"
        : "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best";

      const ext = isAudio ? "%(ext)s" : "mp4";

      await runYtDlp([
        "-f", format,
        "--ffmpeg-location", path.dirname(ffmpegStatic),
        "--merge-output-format", "mp4",
        "-o", `${folderPath}/%(title)s.${ext}`,
        "--no-playlist",
        youtubeUrl,
      ]);

      console.log(`========> done`);
    }
  } catch (error) {
    console.log(`\n======== Download error ${error}`);
  } finally {
    console.log("\n======== End download videos ========\n");
  }
}

downloadVideos();
