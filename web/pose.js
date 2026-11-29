// Webcam -> MediaPipe PoseLandmarker -> { time, y, width } samples for SquatTracker.
// Mirrors what Sources/SquatsKit/PoseFrame.swift extracts from Vision's HumanBodyPoseObservation:
// shoulder midpoint height (y, image-height units, origin top here — see note below) and
// shoulder-to-shoulder distance (width), with a minimum per-joint confidence.

import { FilesetResolver, PoseLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";

// MediaPipe's BlazePose landmark indices for the shoulders.
const LEFT_SHOULDER = 11;
const RIGHT_SHOULDER = 12;

export class PoseCamera {
  constructor() {
    this.onFrame = null; // (sample: {time,y,width}|null, landmarks) => void
    this._landmarker = null;
    this._video = null;
    this._stream = null;
    this._raf = null;
    this._minConfidence = 0.3;
  }

  /** @returns {Promise<"running"|"denied"|"noCamera">} */
  async start(videoEl) {
    this._video = videoEl;
    try {
      this._stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
    } catch (err) {
      return err && err.name === "NotFoundError" ? "noCamera" : "denied";
    }
    videoEl.srcObject = this._stream;
    await videoEl.play();

    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    );
    this._landmarker = await PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numPoses: 1,
    });

    this._loop();
    return "running";
  }

  stop() {
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
    if (this._stream) {
      for (const track of this._stream.getTracks()) track.stop();
      this._stream = null;
    }
    if (this._landmarker) {
      this._landmarker.close();
      this._landmarker = null;
    }
  }

  _loop() {
    this._raf = requestAnimationFrame(() => this._tick());
  }

  _tick() {
    if (!this._landmarker || !this._video || this._video.readyState < 2) {
      this._loop();
      return;
    }
    const time = performance.now();
    const result = this._landmarker.detectForVideo(this._video, time);
    const sample = this._sampleFrom(result, time / 1000);
    if (this.onFrame) this.onFrame(sample, result);
    this._loop();
  }

  /** Shoulder midpoint height and shoulder distance, in image-height units; null unless confident. */
  _sampleFrom(result, timeSeconds) {
    const landmarks = result?.landmarks?.[0];
    if (!landmarks) return null;
    const l = landmarks[LEFT_SHOULDER];
    const r = landmarks[RIGHT_SHOULDER];
    if (!l || !r) return null;
    const lc = l.visibility ?? 0;
    const rc = r.visibility ?? 0;
    if (lc < this._minConfidence || rc < this._minConfidence) return null;
    // MediaPipe normalizes x to image width and y to image height already (0..1), origin top-left.
    // PoseFrame.swift uses Vision's bottom-left, y-up convention; SquatTracker only ever compares
    // y to itself (how far shoulders moved) and is agnostic to the vertical origin's direction as
    // long as "down" means a larger drop. MediaPipe's y grows downward, which is a sign flip from
    // Vision's y-up — we invert it here so "drop" (bending the knees) still means "y increases".
    const y = 1 - (l.y + r.y) / 2;
    const width = Math.hypot(l.x - r.x, l.y - r.y);
    return { time: timeSeconds, y, width };
  }
}
