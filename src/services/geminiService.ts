import { GoogleGenAI, Type } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
const genAI = apiKey ? new GoogleGenAI({ apiKey }) : null;

export interface CandidateScore {
  name: string;
  globalScore: number;
  skillsScore: number;
  experienceScore: number;
  educationScore: number;
  keywordsScore: number;
  softSkillsScore: number;
  stabilityScore: number;
  strengths: string[];
  weaknesses: string[];
  recommendation: string;
}

export interface AnalysisResponse {
  jobTitle: string;
  candidates: CandidateScore[];
}

export async function analyzeCandidates(
  jobDescription: string,
  cvTexts: { name: string; text: string }[]
): Promise<AnalysisResponse> {
  if (!genAI) {
    throw new Error("Clé API Gemini non configurée.");
  }

  const model = "gemini-3-flash-preview";
  
  const prompt = `
    Tu es un expert en recrutement RH de haut niveau. 
    Analyse les CV suivants par rapport à la description de poste (Job Description) fournie.
    
    JOB DESCRIPTION (TRONQUÉE SI TROP LONGUE):
    ${jobDescription.substring(0, 10000)}
    
    CANDIDATS (TEXTES TRONQUÉS SI TROP LONGS):
    ${cvTexts.map((cv, i) => `CANDIDAT ${i + 1} (${cv.name}):\n${cv.text.substring(0, 15000)}`).join("\n\n")}
    
    CRITÈRES DE SCORING:
    - Correspondance des compétences clés (30%)
    - Expérience pertinente (25%)
    - Niveau d'éducation et certifications (15%)
    - Correspondance des mots-clés du poste (15%)
    - Soft skills et réalisations importantes (10%)
    - Stabilité professionnelle / progression de carrière (5%)
    
    Pour chaque candidat, fournis un objet JSON avec les scores sur 100 pour chaque catégorie, un score global, les points forts, les points faibles et une recommandation finale.
    Tu DOIS retourner un tableau JSON d'objets, un pour chaque candidat analysé.
  `;

  try {
    const response = await genAI.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            jobTitle: { 
              type: Type.STRING, 
              description: "Le titre exact du poste extrait de la fiche de poste (ex: Product Owner, Développeur Full-Stack)" 
            },
            candidates: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  globalScore: { type: Type.NUMBER },
                  skillsScore: { type: Type.NUMBER },
                  experienceScore: { type: Type.NUMBER },
                  educationScore: { type: Type.NUMBER },
                  keywordsScore: { type: Type.NUMBER },
                  softSkillsScore: { type: Type.NUMBER },
                  stabilityScore: { type: Type.NUMBER },
                  strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                  weaknesses: { type: Type.ARRAY, items: { type: Type.STRING } },
                  recommendation: { type: Type.STRING },
                },
                required: [
                  "name", "globalScore", "skillsScore", "experienceScore", 
                  "educationScore", "keywordsScore", "softSkillsScore", 
                  "stabilityScore", "strengths", "weaknesses", "recommendation"
                ],
              },
            },
          },
          required: ["jobTitle", "candidates"],
        },
      },
    });

    const text = response.text;
    if (!text) {
      throw new Error("Le modèle n'a retourné aucun contenu.");
    }

    const result = JSON.parse(text);
    if (!result.candidates || !Array.isArray(result.candidates) || result.candidates.length === 0) {
      throw new Error("Aucun résultat d'analyse n'a été généré.");
    }

    return result;
  } catch (e: any) {
    console.error("Erreur Gemini:", e);
    throw new Error(e.message || "Échec de l'analyse des candidats par l'IA.");
  }
}
