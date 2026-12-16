// The written report for a saved analysis, from Gemini.
import { GoogleGenerativeAI } from '@google/generative-ai';
import fs from 'fs';
import { withRetry } from '../../shared/retry.js';

/** Without a picture, the model is told so and is not asked about anything visual. */
export function reportPrompt(summary, hasImage) {
    const picture = hasImage
        ? 'A snapshot from the video is attached.'
        : 'No picture is attached. Do not describe the scene, the road, the weather or anything else that could only be known by looking.';
    const sections = hasImage
        ? 'infrastructure, what is visible, accident assessment and recommendations'
        : 'summary of the measurements, accident assessment and recommendations';
    return `
You write reports for a traffic monitoring system.
Data from the video: ${JSON.stringify(summary, (key, value) => (key === 'crossings' ? undefined : value))}
The "verification" field is the final decision on whether there was an accident:
confirmed, clear, or unavailable (nobody could check, so claim neither). Do not contradict it.
${picture}

Reply with JSON with exactly two keys:
"html_report": an HTML report using <h3>, <ul>, <li>, <strong>, with sections for
  ${sections}.
"sms_summary": plain text, at most 160 characters.
`;
}

export function makeReportWriter(env) {
    const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({
        model: "gemini-2.5-flash",
        generationConfig: { responseMimeType: "application/json" }
    });

    /** Returns the HTML report and a short summary for messages (if one was made). */
    return async (analysis_summary, snapshot_path, verdict) => {
        let aiReport = "AI Report not generated (Missing Key or Snapshot)";
        let smsSummary;

        // DEBUGGING LOGS
        console.log("--- Analysis Request Debug ---");
        console.log("Has API Key:", !!process.env.OPENROUTER_API_KEY);
        console.log("Snapshot Path:", snapshot_path);
        console.log("File Exists:", snapshot_path ? fs.existsSync(snapshot_path) : "N/A");

        // --- Google Gemini Integration ---
        if (env.GEMINI_API_KEY) {
            try {
                const hasImage = Boolean(snapshot_path) && fs.existsSync(snapshot_path);
                const promptText = reportPrompt(analysis_summary, hasImage);

                let promptParts = [promptText];

                if (hasImage) {
                    // Vision Request
                    const imageBuffer = fs.readFileSync(snapshot_path);
                    const imagePart = {
                        inlineData: {
                            data: imageBuffer.toString('base64'),
                            mimeType: "image/jpeg"
                        }
                    };
                    promptParts.push(imagePart);
                } else {
                    console.log("Generating Text-Only Report (No Snapshot)");
                }

                const result = await withRetry(() => model.generateContent(promptParts, { timeout: 60000 }));
                const response = await result.response;
                const jsonText = response.text();

                try {
                    // Clean up potential markdown and extract JSON object
                    let cleanJson = jsonText.replace(/```json/g, '').replace(/```/g, '').trim();
                    const firstBrace = cleanJson.indexOf('{');
                    const lastBrace = cleanJson.lastIndexOf('}');

                    if (firstBrace !== -1 && lastBrace !== -1) {
                        cleanJson = cleanJson.substring(firstBrace, lastBrace + 1);
                    }

                    const parsed = JSON.parse(cleanJson);

                    aiReport = parsed.html_report;      // For Email & Web
                    smsSummary = parsed.sms_summary; // For WhatsApp
                } catch (e) {
                    console.error("Failed to parse Gemini JSON:", e);
                    aiReport = jsonText; // Fallback to raw text
                    smsSummary = "Alert: Accident / Incident detected. See email for details.";
                }

                console.log("Gemini Report Generated (JSON Mode)");

            } catch (aiError) {
                console.error("Gemini Failed:", aiError.message);
                aiReport = "AI Analysis Failed: the report service was busy. The results are saved.";
                smsSummary = verdict.reason; // the alert still says what was seen
            }
        }

        return { aiReport, smsSummary };
    };
}
