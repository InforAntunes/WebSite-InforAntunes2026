import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";
import {
  leadFormConfigs,
  type LeadFormType,
} from "../src/components/leadFormConfigs.js";
import {
  EMAIL_PATTERN,
  NAME_PATTERN,
  NIF_PATTERN,
  isValidPhone,
} from "../src/components/leadValidation.js";

const sources = {
  contact: ["contact", "Contacto geral", "Website"],
  assistant: ["assistant", "Pedido de contacto", "Assistente virtual"],
  software: ["contact", "Pedido de informação", "Software de gestão"],
  robotics: ["robotics", "Pedido de demonstração", "Robótica"],
  payments: ["payments", "Pedido de demonstração", "Pagamentos automáticos"],
  cashlogy: ["payments", "Pedido de demonstração", "Cashlogy"],
  compact: ["payments", "Pedido de demonstração", "Compact"],
  xd: ["managementSoftware", "Pedido de demonstração", "XD"],
  winrest: ["managementSoftware", "Pedido de demonstração", "WinRest"],
  zonesoft: ["managementSoftware", "Pedido de demonstração", "ZoneSoft"],
  services: ["serviceQuote", "Pedido de orçamento", "Serviços"],
  "sistema-ponto": ["timeTracking", "Pedido de demonstração", "Sistema Ponto"],
  "ciberseguranca-infraestrutura": [
    "cybersecurityInfrastructure",
    "Pedido de avaliação",
    "Cibersegurança e Infraestrutura",
  ],
} as const;
const labels: Record<string, string> = {
  nome: "Nome",
  empresa: "Empresa",
  telefone: "Telefone",
  mensagem: "Mensagem",
  email: "E-mail",
  contact: "Contacto",
  company: "Empresa",
  businessType: "Tipo de negócio",
  nif: "NIF",
  dailyRevenue: "Faturação diária",
  software: "Software atual",
  paymentPoints: "Pontos de venda ou pagamento",
  needs: "Necessidades",
  services: "Serviços",
  description: "Descrição",
  equipmentCount: "Equipamentos",
  employeeCount: "Colaboradores",
  phone: "Telefone",
  solucao: "Solução de interesse",
};
const text = z.string().trim().max(250);
const envelope = z.object({
  source: z.enum(Object.keys(sources) as [keyof typeof sources]),
  path: z
    .string()
    .max(250)
    .regex(/^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*\/?)?$/),
  started: z.number().int().positive(),
  website: z.string().max(250),
  values: z.record(z.string(), z.unknown()),
  token: z.string().max(2048).optional(),
});
const contact = z.strictObject({
  nome: text.min(1).max(100).regex(NAME_PATTERN),
  empresa: text,
  email: z.email().max(254).regex(EMAIL_PATTERN),
  telefone: text.refine((value) => !value || isValidPhone(value)),
  mensagem: z.string().trim().min(1).max(5000),
});
const assistantContact = z.strictObject({
  nome: text.min(1).max(100).regex(NAME_PATTERN),
  empresa: text,
  email: z.email().max(254).regex(EMAIL_PATTERN),
  telefone: text.refine((value) => !value || isValidPhone(value)),
  solucao: text.min(1).max(100),
  consent: z.literal(true),
});
function parseValues(type: string, values: unknown) {
  if (type === "contact") return contact.safeParse(values);
  if (type === "assistant") return assistantContact.safeParse(values);
  const shape: Record<string, z.ZodType> = { consent: z.literal(true) };
  for (const field of leadFormConfigs[type as LeadFormType].fields) {
    const base = field.type === "textarea" ? z.string().trim().max(5000) : text;
    if (field.type === "multiselect") {
      shape[field.name] = z.array(text.min(1)).min(1).max(30);
    } else if (field.type === "email") {
      shape[field.name] = z.email().max(254).regex(EMAIL_PATTERN);
    } else if (field.type === "tel") {
      shape[field.name] = text.refine(isValidPhone);
    } else if (field.name === "contact") {
      shape[field.name] = text.max(100).regex(NAME_PATTERN);
    } else if (field.name === "nif") {
      shape[field.name] = text.refine(
        (value) => !value || NIF_PATTERN.test(value),
      );
    } else {
      shape[field.name] = field.required ? base.min(1) : base.optional();
    }
  }
  return z.strictObject(shape).safeParse(values);
}
const LIMIT = 32768;
const siteUrl = "https://www.inforantunes.com";
const logoUrl = `${siteUrl}/logo-email.png`;

function escapeHtml(value: unknown): string {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
}

function emailLayout(content: string): string {
  return `<!doctype html>
<html lang="pt">
  <body style="margin:0;padding:24px;background:#f3f6f9;font-family:Arial,Helvetica,sans-serif;color:#243746">
    <div style="max-width:640px;margin:0 auto;padding:32px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px">
      ${content}
      <div style="margin-top:28px;padding-top:20px;border-top:1px solid #e2e8f0">
        <img src="${logoUrl}" alt="InforAntunes" width="220" style="display:block;width:220px;max-width:100%;height:auto">
      </div>
    </div>
  </body>
</html>`;
}

async function body(req: IncomingMessage & { body?: unknown }) {
  if (req.body !== undefined) {
    const raw =
      typeof req.body === "string" ? req.body : JSON.stringify(req.body);
    if (Buffer.byteLength(raw) > LIMIT) throw Error();
    return JSON.parse(raw);
  }
  let size = 0;
  const parts: Buffer[] = [];
  for await (const part of req) {
    size += Buffer.byteLength(part);
    if (size > LIMIT) throw Error();
    parts.push(Buffer.from(part));
  }
  return JSON.parse(Buffer.concat(parts).toString());
}
export default async function leads(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
) {
  const reply = (status: number) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    });
    res.end(JSON.stringify({ ok: status === 200 }));
  };
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return reply(405);
  }
  if (req.headers["content-type"]?.split(";")[0] !== "application/json")
    return reply(415);
  if (req.headers["sec-fetch-site"] === "cross-site") return reply(403);
  let raw: unknown;
  try {
    raw = await body(req);
  } catch {
    return reply(400);
  }
  const parsed = envelope.safeParse(raw);
  if (!parsed.success) return reply(422);
  const { source, path, values, started, website, token } = parsed.data;
  if (website) return reply(200);
  const now = Date.now();
  if (now - started < 2000 || now - started > 86400000) return reply(422);
  const [type, kind, solution] = sources[source];
  const validated = parseValues(type, values);
  if (!validated.success) return reply(422);
  const {
    RESEND_API_KEY: key,
    CONTACT_FROM_EMAIL: from,
    CONTACT_TO_EMAIL: to,
    TURNSTILE_SECRET_KEY: secret,
  } = process.env;
  if (!key || !from || !to || !secret) return reply(503);
  try {
    if (!token) return reply(422);
    const check = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({ secret, response: token }),
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!check.ok || !(await check.json()).success) return reply(422);
    const data: Record<string, unknown> = validated.data;
    const email = z.email().safeParse(data.email);
    const send = async (message: Record<string, unknown>) => {
      const result = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, ...message }),
        signal: AbortSignal.timeout(10000),
      });
      if (!result.ok) throw Error("delivery");
    };
    const customerName =
      typeof data.contact === "string"
        ? data.contact
        : typeof data.nome === "string"
          ? data.nome
          : "";
    const companyName =
      typeof data.company === "string"
        ? data.company
        : typeof data.empresa === "string"
          ? data.empresa
          : "";
    const subjectContact = (customerName || companyName)
      .replace(/[\r\n]+/g, " ")
      .trim();
    const subject = `[${kind}] ${solution}${subjectContact ? ` | ${subjectContact}` : ""}`;
    const fields = Object.entries(data)
      .filter(
        ([key, value]) =>
          key !== "consent" &&
          value !== undefined &&
          value !== null &&
          value !== "",
      )
      .map(([key, value]) => ({
        key,
        label: labels[key] ?? key,
        value: Array.isArray(value) ? value.join(", ") : String(value),
      }));
    const contactFieldKeys = new Set([
      "nome",
      "contact",
      "empresa",
      "company",
      "email",
      "telefone",
      "phone",
    ]);
    const contactFields = fields.filter(({ key }) => contactFieldKeys.has(key));
    const requestFields = fields.filter(
      ({ key }) => !contactFieldKeys.has(key),
    );
    const receivedAt = new Intl.DateTimeFormat("pt-PT", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "Europe/Lisbon",
    }).format(now);
    const renderFieldRows = (
      items: typeof fields,
      emptyMessage: string,
    ): string =>
      items.length > 0
        ? items
            .map(({ key, label, value }) => {
              const content =
                key === "email" && email.success
                  ? `<a href="mailto:${escapeHtml(email.data)}" style="color:#005fa8;text-decoration:none">${escapeHtml(value)}</a>`
                  : escapeHtml(value).replace(/\n/g, "<br>");

              return `<tr>
                <td width="34%" style="padding:11px 14px;border-bottom:1px solid #edf1f5;color:#637586;font-size:13px;line-height:1.5;vertical-align:top">${escapeHtml(label)}</td>
                <td style="padding:11px 14px;border-bottom:1px solid #edf1f5;color:#243746;font-size:14px;line-height:1.55;vertical-align:top;word-break:break-word">${content}</td>
              </tr>`;
            })
            .join("")
        : `<tr><td style="padding:12px 14px;color:#637586;font-size:13px">${escapeHtml(emptyMessage)}</td></tr>`;
    const contactRows = renderFieldRows(
      contactFields,
      "Sem dados de contacto adicionais.",
    );
    const requestRows = renderFieldRows(
      requestFields,
      "O formulário não tinha campos adicionais.",
    );
    const consentStatus = data.consent
      ? "Consentimento prestado"
      : "Não solicitado neste formulário";
    const internalHtml = emailLayout(`
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6">Olá, equipa InforAntunes,</p>
      <p style="margin:0 0 22px;font-size:15px;line-height:1.7">Recebemos um novo pedido através do website. Seguem os dados para acompanhamento.</p>
      <div style="padding:18px 20px;background:#f3f6f9;border-radius:8px">
        <h1 style="margin:0 0 12px;color:#073b63;font-size:17px">Resumo do pedido</h1>
        <ul style="margin:0;padding-left:20px;font-size:14px;line-height:1.8">
          <li><strong>Tipo:</strong> ${escapeHtml(kind)}</li>
          <li><strong>Solução:</strong> ${escapeHtml(solution)}</li>
          <li><strong>Recebido em:</strong> ${escapeHtml(receivedAt)}</li>
          <li><strong>Página de origem:</strong> <a href="${siteUrl}${escapeHtml(path)}" style="color:#005fa8">${escapeHtml(path)}</a></li>
        </ul>
      </div>
      <h2 style="margin:24px 0 9px;color:#073b63;font-size:16px">Contacto do cliente</h2>
      <table role="presentation" style="width:100%;border:1px solid #e5ebf0;border-collapse:collapse">${contactRows}</table>
      <h2 style="margin:24px 0 9px;color:#073b63;font-size:16px">Detalhes do pedido</h2>
      <table role="presentation" style="width:100%;border:1px solid #e5ebf0;border-collapse:collapse">${requestRows}</table>
      <p style="margin:18px 0 0;padding:11px 14px;background:#f3f6f9;border-radius:6px;color:#637586;font-size:12px;line-height:1.5">Privacidade: ${escapeHtml(consentStatus)}</p>
      <p style="margin:22px 0 16px;font-size:14px;line-height:1.7">Para contactar o cliente, responda diretamente a este e-mail. Os contactos da InforAntunes são +351 261 416 670 e +351 962 481 504.</p>
      <p style="margin:0;font-size:14px;line-height:1.7">Com os melhores cumprimentos,<br><strong>Equipa InforAntunes</strong></p>
    `);
    const internalText = [
      "Olá, equipa InforAntunes,",
      "",
      "Recebemos um novo pedido através do website. Seguem os dados para acompanhamento.",
      "",
      "RESUMO DO PEDIDO",
      `Tipo: ${kind}`,
      `Solução: ${solution}`,
      `Recebido em: ${receivedAt}`,
      `Página de origem: ${siteUrl}${path}`,
      "",
      "CONTACTO DO CLIENTE",
      ...contactFields.map(({ label, value }) => `${label}: ${value}`),
      "",
      "DETALHES DO PEDIDO",
      ...requestFields.map(({ label, value }) => `${label}: ${value}`),
      "",
      `Privacidade: ${consentStatus}`,
      "",
      "Para contactar o cliente, responda diretamente a este e-mail.",
      "",
      "Com os melhores cumprimentos,",
      "Equipa InforAntunes",
    ].join("\n");

    await send({
      to,
      subject,
      ...(email.success ? { reply_to: email.data } : {}),
      text: internalText,
      html: internalHtml,
    });
    if (email.success) {
      try {
        const greeting = customerName ? `Olá, ${customerName},` : "Olá,";
        const summary = [
          `<li><strong>Assunto:</strong> ${escapeHtml(kind)}</li>`,
          `<li><strong>Solução:</strong> ${escapeHtml(solution)}</li>`,
        ].join("");
        await send({
          to: email.data,
          subject: "Recebemos o seu pedido | InforAntunes",
          text: [
            greeting,
            "",
            "Obrigado por contactar a InforAntunes. Recebemos o seu pedido e a nossa equipa vai analisá-lo.",
            "Entraremos em contacto consigo brevemente. Habitualmente respondemos em menos de 24 horas.",
            "",
            "Resumo do pedido:",
            `Assunto: ${kind}`,
            `Solução: ${solution}`,
            "",
            "Se precisar de acrescentar alguma informação, responda a este e-mail ou contacte-nos através de geral@inforantunes.com, +351 261 416 670 ou +351 962 481 504.",
            "",
            "Com os melhores cumprimentos,",
            "Equipa InforAntunes",
            "",
            "InforAntunes",
          ].join("\n"),
          html: emailLayout(`
            <p style="margin:0 0 18px;font-size:15px;line-height:1.6">${escapeHtml(greeting)}</p>
            <p style="margin:0 0 14px;font-size:15px;line-height:1.7">Obrigado por contactar a <strong>InforAntunes</strong>. Recebemos o seu pedido e a nossa equipa vai analisá-lo.</p>
            <p style="margin:0 0 22px;font-size:15px;line-height:1.7">Entraremos em contacto consigo brevemente. Habitualmente respondemos em menos de 24 horas.</p>
            <div style="padding:18px 20px;background:#f3f6f9;border-radius:8px">
              <h1 style="margin:0 0 12px;color:#073b63;font-size:17px">Resumo do pedido</h1>
              <ul style="margin:0;padding-left:20px;font-size:14px;line-height:1.8">${summary}</ul>
            </div>
            <p style="margin:22px 0 16px;font-size:14px;line-height:1.7">Se precisar de acrescentar alguma informação, responda a este e-mail ou contacte-nos através de <a href="mailto:geral@inforantunes.com" style="color:#005fa8">geral@inforantunes.com</a>, <a href="tel:+351261416670" style="color:#005fa8">+351 261 416 670</a> ou <a href="tel:+351962481504" style="color:#005fa8">+351 962 481 504</a>.</p>
            <p style="margin:0;font-size:14px;line-height:1.7">Com os melhores cumprimentos,<br><strong>Equipa InforAntunes</strong></p>
          `),
        });
      } catch {
        console.warn("Falha na confirmação do pedido já aceite.");
      }
    }
    return reply(200);
  } catch {
    return reply(502);
  }
}
