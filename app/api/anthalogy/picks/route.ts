// "Final answer": her picks go straight to Samuel's inbox. The address lives in env, not the repo.
import { NextRequest, NextResponse } from 'next/server';
import nodemailer from 'nodemailer';

let lastSent = 0;

export async function POST(req: NextRequest) {
  const to = process.env.ANTHALOGY_NOTIFY_TO;
  if (!to || !process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) return NextResponse.json({ ok: false }, { status: 503 });
  if (Date.now() - lastSent < 20_000) return NextResponse.json({ ok: true });
  const body = await req.json().catch(() => null) as { text?: unknown } | null;
  const text = typeof body?.text === 'string' ? body.text.slice(0, 8000) : '';
  if (!text.trim()) return NextResponse.json({ ok: false }, { status: 400 });
  const t = nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
  try {
    await t.sendMail({ from: `"Anthalogy" <${process.env.GMAIL_USER}>`, to, subject: 'Her Anthalogy picks are in', text });
    lastSent = Date.now();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 502 });
  }
}
