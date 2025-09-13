# Video Generation with Manim

This document explains how the video generation feature works in the Math AI Solver application.

## Overview

The video generation process consists of three main components:

1. **Manim Script Generation** - TypeScript service that creates Python scripts
2. **Video Rendering** - Python script that converts scripts to videos
3. **Video Serving** - Node.js backend that serves the rendered videos

## Workflow

```
1. User uploads math problem image
         ↓
2. Gemini API solves the problem and returns steps
         ↓
3. ManimGenerator.ts creates Python scripts for each step
         ↓
4. User clicks "Render Videos" in the UI
         ↓
5. video_generator.py renders scripts to MP4 videos
         ↓
6. Videos are served through the Node.js API
         ↓
7. User can view videos in the browser
```

## Component Details

### 1. Manim Script Generation (TypeScript)

- **File**: `src/services/manimGenerator.ts`
- **Function**: `generateManimScriptsForAllSteps()`
- **Process**: 
  - Takes each solution step from Gemini
  - Sends step to Gemini with prompt to generate Manim code
  - Saves Python scripts to `manim_scripts/` directory

### 2. Video Rendering (Python)

- **File**: `video_generator.py`
- **Function**: `render_script()`
- **Process**:
  - Finds all Python scripts in `manim_scripts/`
  - Executes `manim` command for each script
  - Saves videos to `rendered_videos/` directory

### 3. Video Serving (Node.js)

- **File**: `src/main.ts`
- **Endpoints**:
  - `POST /videos/render/:reqId` - Trigger rendering
  - `GET /videos/rendered/:reqId` - List rendered videos
  - `GET /videos/rendered/:reqId/:filename` - Serve video file

## API Endpoints

### Trigger Video Rendering
```
POST /videos/render/{requestId}
```

### Get Rendered Videos List
```
GET /videos/rendered/{requestId}
```

Response:
```json
{
  "videos": [
    "/videos/rendered/abc123/request_abc123_step_1.mp4",
    "/videos/rendered/abc123/request_abc123_step_2.mp4"
  ]
}
```

### Serve Video File
```
GET /videos/rendered/{requestId}/{filename}
```

## Quality Settings

The video generator supports multiple quality levels:

- `low_quality` (-l): Fastest rendering, smaller files
- `medium_quality` (-m): Balanced quality and performance
- `high_quality` (-h): Better quality, longer rendering
- `production_quality` (-p): Best quality, slowest rendering

## Running the Video Generator

### Manual Execution
```bash
# Render all scripts
python video_generator.py --render-all

# Watch for new scripts and render automatically
python video_generator.py --watch

# Render with specific quality
python video_generator.py --render-all --quality high
```

### Through npm scripts
```bash
# Render all videos
npm run video:render

# Watch mode
npm run video:watch

# Set up dependencies
npm run video:setup
```

## Requirements

1. **Python 3.7+**
2. **FFmpeg** (required by Manim)
3. **Manim Library** (`pip install manim`)
4. **Node.js Backend** (for serving videos)

## Troubleshooting

### Common Issues

1. **Manim not found**: Install with `pip install manim`
2. **FFmpeg missing**: Install FFmpeg and add to PATH
3. **Rendering timeout**: Use lower quality settings for faster rendering
4. **Memory errors**: Reduce quality or render one video at a time

### Debugging

1. Check the terminal output for error messages
2. Verify Python and Manim are working: `python -c "import manim"`
3. Test with the sample script: `python test_manim_script.py`