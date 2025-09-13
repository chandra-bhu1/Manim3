import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import 'dotenv/config';
import { RequestResult } from '../types';

// Configuration
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${GEMINI_API_KEY}`;

// Directory for storing generated Manim scripts
const MANIM_SCRIPTS_DIR = path.join(process.cwd(), 'manim_scripts');
if (!fs.existsSync(MANIM_SCRIPTS_DIR)) {
  fs.mkdirSync(MANIM_SCRIPTS_DIR, { recursive: true });
}

/**
 * Generate a Manim Python script for a given step
 * @param stepText The text content of the step
 * @param stepIndex The index of the step (0-based)
 * @param requestId The unique ID for this request
 * @returns The file path of the generated Manim script
 */
export async function generateManimScriptForStep(stepText: string, stepIndex: number, requestId: string): Promise<string> {
  if (!GEMINI_API_KEY || GEMINI_API_KEY === "YOUR_GEMINI_API_KEY_HERE") {
    throw new Error("GEMINI_API_KEY is not set in the .env file.");
  }

  try {
    // Create a prompt for generating the Manim script
    const prompt = `
      You are an expert in creating educational animations with Manim (Mathematical Animation Engine).
      Based on the following step of a mathematical problem solution, create a complete, runnable Manim Python script:
      
      "${stepText}"
      
      Requirements for the script:
      1. Create a class that inherits from Scene
      2. Use appropriate Manim objects (Text, MathTex, Shapes, etc.) to visualize the step
      3. Add clear animations that help explain the concept
      4. Include comments explaining what each part does
      5. Make the animation engaging and educational
      6. The script should be complete and runnable on its own
      7. Use modern Manim syntax (Manim Community version)
      8. Do NOT include any preamble or explanation, just the Python code
      
      Example format:
      \`\`\`python
      from manim import *
      
      class StepVisualization(Scene):
          def construct(self):
              # Your visualization code here
              title = Text("Step Title")
              self.play(Write(title))
              # ... rest of the animation
      \`\`\`
    `;

    const payload = {
      contents: [{
        parts: [
          { text: prompt }
        ]
      }],
      generation_config: {
        temperature: 0.7,
        max_output_tokens: 4096
      }
    };

    const headers = { 'Content-Type': 'application/json' };

    const response = await axios.post(GEMINI_API_URL, payload, { headers });

    if (response.status !== 200 || !response.data.candidates || response.data.candidates.length === 0) {
      throw new Error(`API Error ${response.status}: ${JSON.stringify(response.data)}`);
    }

    const candidate = response.data.candidates[0];
    
    if (candidate.finishReason === 'MAX_TOKENS') {
      throw new Error(`Response exceeded token limit. Try a simpler step or reduce the complexity.`);
    }
    
    if (!candidate.content || !candidate.content.parts || candidate.content.parts.length === 0) {
      throw new Error(`Unexpected API response structure: ${JSON.stringify(response.data)}`);
    }

    // Extract the Python code from the response
    let pythonCode = candidate.content.parts[0].text;
    
    // Remove markdown code block markers if present
    if (pythonCode.startsWith("```python")) {
      pythonCode = pythonCode.substring(10);
    }
    if (pythonCode.endsWith("```")) {
      pythonCode = pythonCode.substring(0, pythonCode.length - 3);
    }
    
    // Clean up any extra whitespace
    pythonCode = pythonCode.trim();

    // Generate a filename for the script
    const filename = `request_${requestId}_step_${stepIndex + 1}.py`;
    const filepath = path.join(MANIM_SCRIPTS_DIR, filename);
    
    // Write the script to file
    fs.writeFileSync(filepath, pythonCode);
    
    console.log(`Generated Manim script: ${filepath}`);
    return filepath;
  } catch (error: any) {
    const errorMessage = error.response ? JSON.stringify(error.response.data) : error.message;
    console.error("Error generating Manim script:", errorMessage);
    throw new Error(`Failed to generate Manim script: ${errorMessage}`);
  }
}

/**
 * Process all steps from a completed request and generate Manim scripts for each
 * @param requestId The unique ID for the request
 * @param requestResult The completed request result containing steps
 */
export async function generateManimScriptsForAllSteps(requestId: string, requestResult: RequestResult): Promise<string[]> {
  if (!requestResult.final_answer) {
    throw new Error("No final answer found in request result");
  }

  try {
    // Parse the final answer into structured steps
    const stepRegex = /STEP \d+:[\s\S]*?(?=\nSTEP \d+:|\nFINAL ANSWER:|$)/g;
    const stepMatches = requestResult.final_answer.match(stepRegex) || [];
    
    const scriptPaths: string[] = [];
    
    // Generate a Manim script for each step
    for (let i = 0; i < stepMatches.length; i++) {
      const step = stepMatches[i].trim();
      if (step) {
        try {
          const scriptPath = await generateManimScriptForStep(step, i, requestId);
          scriptPaths.push(scriptPath);
          console.log(`Successfully generated Manim script for step ${i + 1}`);
        } catch (error) {
          console.error(`Failed to generate Manim script for step ${i + 1}:`, error);
          // Continue with other steps even if one fails
        }
      }
    }
    
    return scriptPaths;
  } catch (error: any) {
    console.error("Error processing steps for Manim generation:", error.message);
    throw new Error(`Failed to process steps: ${error.message}`);
  }
}