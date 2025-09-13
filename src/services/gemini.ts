import axios from 'axios';
import * as fs from 'fs';
import 'dotenv/config';
import { requestResults } from '../main'; // Ensure this points to your main server file where the store is exported

// Configuration
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${GEMINI_API_KEY}`;

/**
 * Convert image file to a base64 string.
 * @param filepath The path to the image file.
 * @returns A base64 encoded string of the image.
 */
function imageToBase64(filepath: string): string {
  const imageBuffer = fs.readFileSync(filepath);
  return imageBuffer.toString('base64');
}

/**
 * Processes an image with the Gemini API to solve a math problem.
 * It updates the in-memory request store with the progress and final result.
 * @param filepath The path to the uploaded image file.
 * @param requestId The unique ID for this request.
 */
export async function processImageWithGemini(filepath: string, requestId: string): Promise<void> {
  if (!GEMINI_API_KEY || GEMINI_API_KEY === "YOUR_GEMINI_API_KEY_HERE") {
    console.error("GEMINI_API_KEY is not set in the .env file.");
    requestResults[requestId] = {
      status: 'error',
      error_message: 'Server configuration error: The Gemini API Key is missing.'
    };
    return;
  }

  try {
    const imgStr = imageToBase64(filepath);
    const prompt = `
      You are an expert in solving mathematical problems. Analyze the image,
      extract the problem, and solve it step by step like a JEE mentor.

      Format your response EXACTLY as follows:
      STEP 1: [Descriptive title for this step]
      [Detailed explanation for this step]
      
      STEP 2: [Descriptive title for this step]
      [Detailed explanation for this step]
      
      ...
      
      FINAL ANSWER: [Final result clearly boxed or highlighted]
    `;

    const payload = {
      contents: [{
        parts: [
          { text: prompt },
          { inline_data: { mime_type: 'image/png', data: imgStr } }
        ]
      }],
      generation_config: {
        temperature: 0.5,
        max_output_tokens: 4096
      }
    };

    const headers = { 'Content-Type': 'application/json' };

    // Simulate the 'vision_done' step for the frontend polling mechanism
    requestResults[requestId] = {
        status: 'vision_done',
        extracted_text: 'Parsed the image and identified the mathematical problem. Now proceeding with the solution.'
    };

    const response = await axios.post(GEMINI_API_URL, payload, { headers });
    
    // Log the response for debugging
    console.log("Gemini API Response:", JSON.stringify(response.data, null, 2));

    if (response.status !== 200 || !response.data.candidates || response.data.candidates.length === 0) {
      throw new Error(`API Error ${response.status}: ${JSON.stringify(response.data)}`);
    }

    // Check if the response has the expected structure
    const candidate = response.data.candidates[0];
    
    // Check if the response was cut off due to token limits
    if (candidate.finishReason === 'MAX_TOKENS') {
      throw new Error(`Response exceeded token limit. Try a simpler image or reduce the complexity of the prompt.`);
    }
    
    if (!candidate.content || !candidate.content.parts || candidate.content.parts.length === 0) {
      throw new Error(`Unexpected API response structure: ${JSON.stringify(response.data)}`);
    }

    const textResult = candidate.content.parts[0].text;

    // Store the final completed result
    requestResults[requestId] = {
      ...requestResults[requestId], // keep extracted_text from the vision step
      status: 'completed',
      final_answer: textResult
    };

  } catch (error: any) {
    const errorMessage = error.response ? JSON.stringify(error.response.data) : error.message;
    console.error("Error processing with Gemini:", errorMessage);
    requestResults[requestId] = {
      status: 'error',
      error_message: `An error occurred while contacting the AI service: ${errorMessage}`
    };
  } finally {
      // Clean up the uploaded file to save space
      fs.unlink(filepath, (err) => {
          if (err) console.error(`Failed to delete temporary file: ${filepath}`, err);
      });
  }
}
