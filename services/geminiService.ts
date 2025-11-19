import { GoogleGenAI } from "@google/genai";

const API_KEY = process.env.API_KEY || '';

// Helper to convert Blob to Base64
export const blobToBase64 = (blob: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      // Remove the data URL prefix (e.g., "data:audio/webm;base64,")
      const base64Data = base64String.split(',')[1];
      resolve(base64Data);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

export const transcribeAudioWithGemini = async (audioBlob: Blob): Promise<string> => {
  if (!API_KEY) throw new Error("API Key is missing");

  const ai = new GoogleGenAI({ apiKey: API_KEY });
  const base64Audio = await blobToBase64(audioBlob);
  
  // Note: We use the mime type from the blob, usually 'audio/webm' or 'audio/mp4'
  const mimeType = audioBlob.type || 'audio/webm';

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: mimeType,
            data: base64Audio
          }
        },
        {
          text: "Transcribe the following meeting audio verbatim. Separate speakers if distinct voices are detected. Output ONLY the transcript."
        }
      ]
    }
  });

  return response.text || "No transcript generated.";
};

export const summarizeMeetingWithGemini = async (transcript: string): Promise<string> => {
  if (!API_KEY) throw new Error("API Key is missing");
  
  const ai = new GoogleGenAI({ apiKey: API_KEY });

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: {
      parts: [
        {
          text: `You are an expert minute-taker. Analyze the following meeting transcript and provide a structured summary.
          
          The output should be in Markdown format and include:
          1. **Executive Summary**: A 2-3 sentence overview.
          2. **Key Discussion Points**: Bulleted list of main topics.
          3. **Action Items**: Checklist of tasks assigned (if any), with owners if clear.
          4. **Decisions Made**: Clear list of agreed outcomes.

          TRANSCRIPT:
          ${transcript}`
        }
      ]
    }
  });

  return response.text || "No summary generated.";
};