import fs from 'fs';
import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function main() {
  const content = fs.readFileSync('triviaQuestions.ts', 'utf-8');
  
  const rawDataMatch = content.match(/const rawData: any\[\] = (\[[\s\S]*?\]);\n\nexport const triviaCategories/);
  if (!rawDataMatch) throw new Error("Could not find rawData");
  
  let rawDataStr = rawDataMatch[1];
  let rawData = eval("(" + rawDataStr + ")");
  
  for (let i = 0; i < rawData.length; i++) {
    const category = rawData[i];
    const catName = category[1];
    console.log(`Generating for ${catName}...`);
    
    for (let diffIdx = 3; diffIdx <= 4; diffIdx++) {
      const diffName = diffIdx === 3 ? 'easy' : 'hard';
      const existingQuestions = category[diffIdx].map(q => q[0]);
      
      const prompt = `Generate exactly 10 trivia questions in Hebrew about the topic: "${catName}". The difficulty should be ${diffName}.
      Do NOT include the following questions: ${existingQuestions.join(', ')}.
      Return a JSON array of arrays. Each inner array must have exactly 5 string elements:
      [ "question", "correctAnswer", "incorrectAnswer1", "incorrectAnswer2", "incorrectAnswer3" ]`;
      
      const response = await ai.models.generateContent({
        model: "gemini-3.1-pro-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          }
        }
      });
      
      const newQuestions = JSON.parse(response.text.trim());
      category[diffIdx].push(...newQuestions);
    }
  }
  
  const newRawDataStr = JSON.stringify(rawData, null, 2);
  const newContent = content.replace(rawDataMatch[1], newRawDataStr);
  
  fs.writeFileSync('triviaQuestions.ts', newContent);
  console.log("Done!");
}

main().catch(console.error);
