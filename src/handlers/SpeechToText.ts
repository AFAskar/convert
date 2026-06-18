const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

import type { FileData, FileFormat, FormatHandler } from "../FormatHandler.ts";
import CommonFormats from "src/CommonFormats.ts";

class SpeechToTextHandler implements FormatHandler {
  public name: string = "SpeechToText";
  public supportedFormats?: FileFormat[];
  public ready: boolean = false;

  async init() {
    this.supportedFormats = [
      CommonFormats.FLAC.builder("flac")
        .markLossless()
        .allowFrom(true)
        .allowTo(false),
      CommonFormats.MP3.builder("mp3").allowFrom(true).allowTo(false),
      CommonFormats.WAV.builder("wav")
        .markLossless()
        .allowFrom(true)
        .allowTo(false),
      CommonFormats.OGG.builder("ogg").allowFrom(true).allowTo(false),
      CommonFormats.TEXT.builder("txt")
        .markLossless()
        .allowFrom(false)
        .allowTo(true),
    ];
    this.ready = true;
  }

  async doConvert(
    inputFiles: FileData[],
    inputFormat: FileFormat,
    outputFormat: FileFormat,
  ): Promise<FileData[]> {
    const outputFiles: FileData[] = [];
    console.log(
      "Starting speech-to-text conversion for",
      inputFiles.length,
      "files",
    );

    for (const inputFile of inputFiles) {
      const transcript = await new Promise<string>((resolve, reject) => {
        let resolved = false;

        const recognition = new SpeechRecognition();
        recognition.lang = "en-US";
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        recognition.continuous = false;

        const audioBlob = new Blob([inputFile.bytes as BlobPart], {
          type: inputFormat.mime,
        });
        const audioUrl = URL.createObjectURL(audioBlob);
        const audio = new Audio(audioUrl);

        const cleanup = () => {
          URL.revokeObjectURL(audioUrl);
          audio.pause();
          audio.removeAttribute("src");
          audio.load();
        };

        const finish = (text: string) => {
          if (resolved) return;
          resolved = true;
          cleanup();
          resolve(text);
        };

        const fail = (err: Error) => {
          if (resolved) return;
          resolved = true;
          cleanup();
          reject(err);
        };

        audio.addEventListener("error", () => {
          const error = audio.error;
          fail(
            new Error(
              `Audio error: ${error?.code ?? "unknown"} - ${error?.message ?? "failed to load/decode audio"}`,
            ),
          );
        });

        audio.addEventListener("canplay", () => {
          const stream = audio.captureStream();
          const audioTrack = stream.getAudioTracks()[0];

          audio.play().catch((err) => {
            fail(
              new Error(`Audio playback failed: ${err?.message ?? String(err)}`),
            );
          });
          recognition.start(audioTrack);
          console.log(
            "Speech recognition started for file:",
            inputFile.name,
            "at",
            new Date().toISOString(),
          );
        });

        audio.addEventListener("ended", () => {
          console.log("Audio ended for file:", inputFile.name);
          if (!resolved) {
            recognition.stop();
          }
        });

        recognition.onresult = (event) => {
          let transcript = "";

          for (let i = event.resultIndex; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript + " ";
            console.log(
              `Received transcript chunk for file: ${inputFile.name} - "${event.results[i][0].transcript}" (confidence: ${event.results[i][0].confidence}) at ${new Date().toISOString()}`,
            );
          }
          console.log(
            "Final transcript for file:",
            inputFile.name,
            "is:",
            transcript.trim(),
          );
          finish(transcript.trim());
        };

        recognition.onnomatch = () => {
          console.log("No speech match for file:", inputFile.name);
          finish("");
        };

        recognition.onspeechend = () => {
          recognition.stop();
          console.log(
            "Speech recognition stopped for file:",
            inputFile.name,
            "at",
            new Date().toISOString(),
          );
        };

        recognition.onend = () => {
          console.log(
            "Speech recognition ended for file:",
            inputFile.name,
          );
          if (!resolved) {
            finish("");
          }
        };

        recognition.onerror = (event) => {
          fail(
            new Error(`Speech recognition error: ${event.error}`),
          );
        };

        setTimeout(() => {
          if (!resolved) {
            console.log(
              "Timeout waiting for speech recognition on file:",
              inputFile.name,
            );
            finish("");
          }
        }, 60000);
      });

      outputFiles.push({
        name: inputFile.name.replace(/\.[^/.]+$/, "") + ".txt",
        bytes: new TextEncoder().encode(transcript),
      });
    }
    return outputFiles;
  }
}

export default SpeechToTextHandler;
