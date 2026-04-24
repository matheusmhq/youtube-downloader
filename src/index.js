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


function createFolder(nameFolder) {
  fs.mkdirSync(nameFolder, { recursive: true });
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

function buildArgs(youtubeUrl, folderPath, isAudio) {
  const format = isAudio
    ? "bestaudio/best"
    : "bestvideo[vcodec^=avc1][ext=mp4]+bestaudio[acodec^=mp4a][ext=m4a]/bestvideo[vcodec^=avc1]+bestaudio[acodec^=mp4a]/bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best";

  const args = [
    "-f", format,
    "--ffmpeg-location", path.dirname(ffmpegStatic),
    "-o", `${folderPath}/%(title)s.%(ext)s`,
    "--no-playlist",
    youtubeUrl,
  ];

  if (isAudio) {
    args.push(
      "-x",
      "--audio-format", "mp3",
      "--audio-quality", "0"
    );
  } else {
    args.push(
      "--merge-output-format", "mp4",
      "--postprocessor-args", "ffmpeg:-vcodec libx264 -acodec aac",
      "--recode-video", "mp4"
    );
  }

  return args;
}

async function downloadGroup(group) {
  const isAudio = group.format === "audio";
  const outputPath = isAudio ? pathAudios : pathVideos;
  const folderPath = `${outputPath}/${group.folderName}`;
  createFolder(folderPath);

  console.log(`\n======== Pasta: ${group.folderName} [${group.format}] (${group.urls.length} itens) ========\n`);

  const total = group.urls.length;
  for (let i = 0; i < total; i++) {
    const youtubeUrl = group.urls[i];
    const remaining = total - (i + 1);
    console.log(`========> [${i + 1}/${total}] (faltam ${remaining}) downloading "${youtubeUrl}"`);
    try {
      await runYtDlp(buildArgs(youtubeUrl, folderPath, isAudio));
      console.log(`========> done`);
    } catch (error) {
      console.log(`========> erro: ${error.message}`);
    }
  }
}

async function downloadVideos() {
  await ensureYtDlp();

  createFolder(pathDownload);
  createFolder(pathVideos);
  createFolder(pathAudios);

  console.log(`\n======== Start download videos ========\n`);

  for (const group of youtubeUrls) {
    await downloadGroup(group);
  }

  console.log("\n======== End download videos ========\n");
}

downloadVideos();
