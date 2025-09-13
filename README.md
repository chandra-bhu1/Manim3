# Math AI Solver

An AI-powered application that solves mathematical problems from images using Google's Gemini API.

## Prerequisites

1. Node.js (version 16 or higher)
2. npm (comes with Node.js)
3. A Google Gemini API key
4. Python 3.7 or higher (for video generation)
5. FFmpeg (required by Manim for video processing)

## Setup Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Create a `.env` file in the project root with your Gemini API key:
   ```env
   # IMPORTANT: Replace with your actual Google Gemini API Key
   GEMINI_API_KEY=your_actual_api_key_here

   # Backend URL for the frontend to connect to
   VITE_BACKEND_URL=http://localhost:8080
   ```

3. **Set up video generator (Python):**
   ```bash
   # Install Python dependencies
   pip install -r requirements.txt
   
   # Or use the setup script
   python setup_video_generator.py
   ```

4. **Run the application:**
   ```bash
   npm start
   ```
   This will start both the frontend and backend servers simultaneously.

   Alternatively, you can run them separately:
   - Frontend only: `npm run dev`
   - Backend only: `npm run server`

5. **Access the application:**
   - Frontend: http://localhost:5173
   - Backend API: http://localhost:8080

## Development Scripts

- `npm run dev` - Start the frontend development server
- `npm run server` - Start the backend server
- `npm start` or `npm run dev:all` - Start both frontend and backend servers
- `npm run build` - Build the application for production
- `npm run preview` - Preview the production build locally
- `npm run lint` - Run ESLint to check for code issues

## How to Use

1. Open the application in your browser (http://localhost:5173)
2. Upload an image containing a mathematical problem
3. Click the send button
4. The application will process the image and display the solution
5. After the solution is displayed, Manim Python scripts will be automatically generated for each step
6. You can view the generated scripts using the "View Generated Scripts" button
7. Click "Render Videos" to generate animated videos for each step
8. View the rendered videos using the "View Video" buttons

## Video Generation

The application can generate educational videos for each step of the solution using Manim:

1. **Automatic Script Generation**: When a solution is complete, Python scripts are automatically generated for each step
2. **Video Rendering**: Click the "Render Videos" button to convert the scripts into MP4 videos
3. **Video Viewing**: Once rendered, videos can be viewed directly in the browser

The video generator supports different quality settings:
- Low Quality (default) - Fast rendering, smaller file size
- Medium Quality - Balanced rendering time and quality
- High Quality - Better quality, longer rendering time
- Production Quality - Best quality, longest rendering time

## Troubleshooting

- If you get "Network Error" messages, make sure both the frontend and backend servers are running
- If the backend fails to start, ensure you have a valid Gemini API key in your `.env` file
- If video rendering fails:
  - Ensure Python 3.7+ is installed
  - Ensure FFmpeg is installed and in your PATH
  - Check that all dependencies are installed (`pip install -r requirements.txt`)
  - Check the terminal output for detailed error messages
- Check the browser's developer console and terminal output for detailed error messages