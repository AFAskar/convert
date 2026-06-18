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
        const recognition = new SpeechRecognition();
        recognition.lang = "en-US";
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        const audioBlob = new Blob([inputFile.bytes as BlobPart], {
          type: inputFormat.mime,
        });
        const audioUrl = URL.createObjectURL(audioBlob);
        const audio = new Audio(audioUrl);

        audio.addEventListener("canplay", () => {
          const stream = audio.captureStream();
          const audioTrack = stream.getAudioTracks()[0];

          audio.play();
          recognition.start(audioTrack);
          console.log(
            "Speech recognition started for file:",
            inputFile.name,
            "at",
            new Date().toISOString(),
          );
        });

        recognition.onresult = (event) => {
          const result = event.results[0][0].transcript;
          console.log(
            "Speech recognition completed for file:",
            inputFile.name,
            "Transcript:",
            result,
            "confidence:",
            event.results[0][0].confidence,
          );
          resolve(result);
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

        recognition.onerror = (event) => {
          reject(new Error(`Speech recognition error: ${event.error}`));
        };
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
