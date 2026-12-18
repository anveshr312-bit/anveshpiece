import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { buildMessages } from '@/src/modules/vegapunk/lib/prompt-builder';
import { ChatMessage } from '@/src/modules/vegapunk/lib/types';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { message, history = [] } = body as { message: string; history: ChatMessage[] };

    if (!message || typeof message !== 'string' || message.length > 2000) {
      return NextResponse.json({ error: 'Invalid message' }, { status: 400 });
    }

    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json({
        error: 'Vegapunk archive offline',
        reply: 'Current records are insufficient to accurately infer that. I am transmitting the error to the main base and notifying the captain for clarification.',
      }, { status: 500 });
    }

    const { systemInstruction, history: geminiHistory, userMessage } = buildMessages(message, history);

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ 
      model: process.env.VEGAPUNK_MODEL || 'gemini-2.5-flash',
      systemInstruction: systemInstruction,
    });

    const chat = model.startChat({
      history: geminiHistory,
      generationConfig: {
        temperature: 0.55,
        maxOutputTokens: 600,
      }
    });

    const result = await chat.sendMessage(userMessage);
    const reply = result.response.text()?.trim() ?? 
      'Current records are insufficient to accurately infer that. I am transmitting the error to the main base and notifying the captain for clarification.';

    return NextResponse.json({ reply }, { status: 200 });
  } catch (err: unknown) {
    console.error('[Vegapunk API]', err);
    const errString = err instanceof Error ? err.message : String(err);
    const isQuota = errString.includes('429') || errString.toLowerCase().includes('quota');

    return NextResponse.json({
      error: 'Archive transmission error',
      detail: errString,
      reply: isQuota 
        ? 'Error 429: Transmission failed. It appears the World Government has cut my funding. (Your Gemini API key has exceeded its quota or billing limit. Please check your plan.)'
        : 'Current records are insufficient to accurately infer that. I am transmitting the error to the main base and notifying the captain for clarification.',
    }, { status: 500 });
  }
}
