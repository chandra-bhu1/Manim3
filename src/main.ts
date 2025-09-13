import express from 'express';
import cors from 'cors';
import multer from 'multer';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { exec } from 'child_process';
import util from 'util';
import 'dotenv/config';
import { processImageWithGemini } from './services/gemini';
import { generateManimScriptsForAllSteps } from './services/manimGenerator';
import { RequestResults } from './types';

const app = express();
const port = process.env.PORT || 8080;
const execPromise = util.promisify(exec);

// In-memory store for request results (Exported for use in other modules)
export const requestResults: RequestResults = {};

// --- Middleware ---
app.use(cors());
app.use(express.json());

// --- File Upload Setup ---
const uploadDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  }
});
const upload = multer({ storage });

// --- API Routes ---

/**
 * @route POST /chain
 * @description Accepts an image file, starts the Gemini processing, and returns a request ID.
 */
app.post('/chain', upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ detail: 'No image file provided.' });
  }

  const requestId = crypto.randomUUID();
  const filepath = req.file.path;

  // Initialize status to 'processing'
  requestResults[requestId] = { status: 'processing' };

  // Start processing in the background (don't await it)
  processImageWithGemini(filepath, requestId);

  // Immediately return the request ID with a 202 Accepted status
  res.status(202).json({ request_id: requestId });
});

/**
 * @route GET /chain/result/:reqId
 * @description Polls for the result of a request using its ID.
 */
app.get('/chain/result/:reqId', (req, res) => {
  const { reqId } = req.params;
  const result = requestResults[reqId];

  if (!result) {
    return res.status(404).json({ detail: 'Request ID not found.' });
  }

  res.status(200).json(result);
});

/**
 * @route GET /manim/scripts/:reqId
 * @description Get the list of generated Manim scripts for a completed request
 */
app.get('/manim/scripts/:reqId', (req, res) => {
  const { reqId } = req.params;
  const result = requestResults[reqId];

  // Check if Manim scripts exist for this request ID, even if the request is not in memory
  const manimScriptsDir = path.join(process.cwd(), 'manim_scripts');
  let scriptsExist = false;
  
  if (fs.existsSync(manimScriptsDir)) {
    const scripts = fs.readdirSync(manimScriptsDir);
    scriptsExist = scripts.some(file => file.startsWith(`request_${reqId}_step_`) && file.endsWith('.py'));
  }

  // If neither result exists in memory nor scripts exist on disk, return error
  if (!result && !scriptsExist) {
    return res.status(404).json({ detail: 'Request ID not found.' });
  }

  // If result exists but is not completed, and no scripts exist yet, return error
  if (result && result.status !== 'completed' && !scriptsExist) {
    return res.status(400).json({ detail: 'Request is not yet completed.' });
  }

  // Check if Manim scripts have been generated
  const manimScriptsDirPath = path.join(process.cwd(), 'manim_scripts');
  if (!fs.existsSync(manimScriptsDirPath)) {
    return res.status(404).json({ detail: 'No Manim scripts directory found.' });
  }

  // Find all scripts for this request
  const scripts = fs.readdirSync(manimScriptsDirPath)
    .filter(file => file.startsWith(`request_${reqId}_step_`) && file.endsWith('.py'))
    .map(file => `/manim/scripts/${reqId}/${file}`);

  res.status(200).json({ scripts });
});

/**
 * @route GET /manim/scripts/:reqId/:filename
 * @description Serve a specific Manim script file
 */
app.get('/manim/scripts/:reqId/:filename', (req, res) => {
  const { reqId, filename } = req.params;
  
  // Validate filename format
  if (!filename.startsWith(`request_${reqId}_step_`) || !filename.endsWith('.py')) {
    return res.status(400).json({ detail: 'Invalid script filename.' });
  }

  const scriptPath = path.join(process.cwd(), 'manim_scripts', filename);
  
  if (!fs.existsSync(scriptPath)) {
    return res.status(404).json({ detail: 'Script file not found.' });
  }

  res.sendFile(scriptPath);
});

/**
 * @route POST /manim/generate/:reqId
 * @description Generate Manim scripts for all steps in a completed request
 */
app.post('/manim/generate/:reqId', async (req, res) => {
  const { reqId } = req.params;
  const result = requestResults[reqId];

  // If result doesn't exist in memory, return error
  // (This endpoint requires the result to be in memory to generate scripts)
  if (!result) {
    return res.status(404).json({ detail: 'Request ID not found.' });
  }

  if (result.status !== 'completed') {
    return res.status(400).json({ detail: 'Request is not yet completed.' });
  }

  try {
    const scriptPaths = await generateManimScriptsForAllSteps(reqId, result);
    const scriptUrls = scriptPaths.map(filepath => {
      const filename = path.basename(filepath);
      return `/manim/scripts/${reqId}/${filename}`;
    });
    
    res.status(200).json({ 
      message: 'Manim scripts generated successfully', 
      scripts: scriptUrls 
    });
  } catch (error: any) {
    res.status(500).json({ 
      detail: 'Failed to generate Manim scripts', 
      error: error.message 
    });
  }
});

/**
 * @route POST /videos/render/:reqId
 * @description Trigger video rendering for all Manim scripts of a request
 */
app.post('/videos/render/:reqId', async (req, res) => {
  const { reqId } = req.params;
  const result = requestResults[reqId];

  // Check if Manim scripts exist for this request ID, even if the request is not in memory
  const manimScriptsDir = path.join(process.cwd(), 'manim_scripts');
  let scriptsExist = false;
  
  if (fs.existsSync(manimScriptsDir)) {
    const scripts = fs.readdirSync(manimScriptsDir);
    scriptsExist = scripts.some(file => file.startsWith(`request_${reqId}_step_`) && file.endsWith('.py'));
  }

  // If neither result exists in memory nor scripts exist on disk, return error
  if (!result && !scriptsExist) {
    return res.status(404).json({ detail: 'Request ID not found.' });
  }

  // If result exists but is not completed, and no scripts exist yet, return error
  if (result && result.status !== 'completed' && !scriptsExist) {
    return res.status(400).json({ detail: 'Request is not yet completed.' });
  }

  try {
    // Check if video generator script exists
    const videoGeneratorPath = path.join(process.cwd(), 'video_generator.py');
    if (!fs.existsSync(videoGeneratorPath)) {
      return res.status(500).json({ detail: 'Video generator script not found.' });
    }

    // Execute the video generator script
    const { stdout, stderr } = await execPromise(`python "${videoGeneratorPath}" --render-all`);
    
    // Check if rendered videos directory exists
    const renderedVideosDir = path.join(process.cwd(), 'rendered_videos');
    if (!fs.existsSync(renderedVideosDir)) {
      fs.mkdirSync(renderedVideosDir, { recursive: true });
    }

    // Check stderr for LaTeX errors
    if (stderr && stderr.includes("latex") && (stderr.includes("not recognized") || stderr.includes("not found"))) {
      return res.status(500).json({ 
        detail: 'LaTeX installation not found. Please install a LaTeX distribution (e.g., MiKTeX for Windows) and ensure it\'s in your system PATH.' 
      });
    }

    // Find all videos for this request
    const videos = fs.readdirSync(renderedVideosDir)
      .filter(file => file.startsWith(`request_${reqId}_step_`) && file.endsWith('.mp4'))
      .map(file => `/videos/rendered/${reqId}/${file}`);

    res.status(200).json({ 
      message: 'Video rendering completed successfully', 
      videos: videos,
      stdout: stdout,
      stderr: stderr
    });
  } catch (error: any) {
    res.status(500).json({ 
      detail: 'Failed to render videos', 
      error: error.message 
    });
  }
});

/** 
 * @route GET /videos/rendered/:reqId
 * @description Get the list of rendered videos for a completed request
 */
app.get('/videos/rendered/:reqId', (req, res) => {
  const { reqId } = req.params;
  const result = requestResults[reqId];

  // Check if Manim scripts exist for this request ID, even if the request is not in memory
  const manimScriptsDir = path.join(process.cwd(), 'manim_scripts');
  let scriptsExist = false;
  
  if (fs.existsSync(manimScriptsDir)) {
    const scripts = fs.readdirSync(manimScriptsDir);
    scriptsExist = scripts.some(file => file.startsWith(`request_${reqId}_step_`) && file.endsWith('.py'));
  }

  // If neither result exists in memory nor scripts exist on disk, return error
  if (!result && !scriptsExist) {
    return res.status(404).json({ detail: 'Request ID not found.' });
  }

  // If result exists but is not completed, and no scripts exist yet, return error
  if (result && result.status !== 'completed' && !scriptsExist) {
    return res.status(400).json({ detail: 'Request is not yet completed.' });
  }

  // Check if rendered videos directory exists
  const renderedVideosDir = path.join(process.cwd(), 'rendered_videos');
  if (!fs.existsSync(renderedVideosDir)) {
    return res.status(404).json({ detail: 'No rendered videos directory found.' });
  }

  // Find all videos - be more flexible in matching
  const files = fs.readdirSync(renderedVideosDir);
  
  // First, try exact match
  let videos = files
    .filter(file => file.startsWith(`request_${reqId}_step_`) && file.endsWith('.mp4'))
    .map(file => `/videos/rendered/${reqId}/${file}`);
  
  // If no exact matches, try partial match (contains the reqId)
  if (videos.length === 0) {
    videos = files
      .filter(file => file.includes(reqId) && file.endsWith('.mp4'))
      .map(file => `/videos/rendered/${reqId}/${file}`);
  }
  
  // If still no matches, return all videos (fallback for debugging)
  if (videos.length === 0) {
    videos = files
      .filter(file => file.endsWith('.mp4'))
      .map(file => `/videos/rendered/${reqId}/${file}`);
  }

  res.status(200).json({ videos });
});

/**
 * @route GET /videos/rendered/:reqId/:filename
 * @description Serve a specific rendered video file
 */
app.get('/videos/rendered/:reqId/:filename', (req, res) => {
  const { reqId, filename } = req.params;
  
  // Validate filename format
  if (!filename.startsWith(`request_${reqId}_step_`) || !filename.endsWith('.mp4')) {
    return res.status(400).json({ detail: 'Invalid video filename.' });
  }

  const videoPath = path.join(process.cwd(), 'rendered_videos', filename);
  
  if (!fs.existsSync(videoPath)) {
    return res.status(404).json({ detail: 'Video file not found.' });
  }

  res.sendFile(videoPath);
});

/**
 * @route POST /chat/followup
 * @description Handles follow-up questions from the user. (Currently a stub)
 */
app.post('/chat/followup', (req, res) => {
    const { user_followup } = req.body;

    if (!user_followup) {
        return res.status(400).json({ detail: "Missing follow-up question." });
    }

    // This is a placeholder. A full implementation would require another LLM call
    // with the conversation history to provide a contextual answer.
    const cannedResponse = `I am a simplified AI and cannot process follow-up questions in this demo. Your question was: "${user_followup}"`;

    res.status(200).json({ answer: cannedResponse });
});


// --- Server Start ---
app.listen(port, () => {
  console.log(`🚀 Backend server running at http://localhost:${port}`);
});