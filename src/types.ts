import { Type } from "@google/genai";

export interface UserDetails {
  name: string;
  age: number;
  gender: string;
}

export interface MedicalParameter {
  name: string;
  value: string;
  unit: string;
  referenceRange: string;
  severity: "Normal" | "Moderate" | "Critical";
  medicalExplanation: string;
  simplifiedExplanation: string;
  reasoning: string;
}

export interface AnalysisResult {
  parameters: MedicalParameter[];
  summary: string;
  noticeableSymptoms: string[];
  lifestyleSuggestions: string[];
  isEmergency: boolean;
  emergencyMessage?: string;
}

export interface SavedReport {
  id: number;
  userName: string;
  userAge: number;
  userGender: string;
  reportDate: string;
  analysisJson: string;
  rawText?: string;
}

export const AnalysisSchema = {
  type: Type.OBJECT,
  properties: {
    parameters: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          value: { type: Type.STRING },
          unit: { type: Type.STRING },
          referenceRange: { type: Type.STRING },
          severity: { 
            type: Type.STRING,
            enum: ["Normal", "Moderate", "Critical"]
          },
          medicalExplanation: { type: Type.STRING },
          simplifiedExplanation: { type: Type.STRING },
          reasoning: { type: Type.STRING }
        },
        required: ["name", "value", "unit", "referenceRange", "severity", "medicalExplanation", "simplifiedExplanation", "reasoning"]
      }
    },
    summary: { type: Type.STRING },
    noticeableSymptoms: {
      type: Type.ARRAY,
      items: { type: Type.STRING }
    },
    lifestyleSuggestions: { 
      type: Type.ARRAY, 
      items: { type: Type.STRING } 
    },
    isEmergency: { type: Type.BOOLEAN },
    emergencyMessage: { type: Type.STRING }
  },
  required: ["parameters", "summary", "noticeableSymptoms", "lifestyleSuggestions", "isEmergency"]
};
