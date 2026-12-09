// Order emails, sent from the shop's Gmail (smokenation420wp@gmail.com) with an app password
// kept in Secret Manager as GMAIL_APP_PASSWORD.
//   1. Customer: "order confirmed" with items, totals and the ship-to address.
//   2. Shop: the same plus phone, note and payment, with a 4x6 address label PDF for the MUNBYN printer.
// A failed email never undoes a paid order; it is only logged.

import nodemailer from 'nodemailer';
import PDFDocument from 'pdfkit';
import type { Order, Settings } from '../../src/data/types';

export const SHOP_EMAIL = 'smokenation420wp@gmail.com';
const GREEN = '#2f6b1f';

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const money = (n: number) => `$${n.toFixed(2)}`;

type Shop = Pick<Settings, 'address' | 'city' | 'phone' | 'email'>;

function itemRows(o: Order) {
  return o.items
    .map(
      (it) => `<tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee">${it.qty} × <b>${esc(it.name)}</b>${it.size ? ` (${esc(it.size)})` : ''}<br><span style="color:#777;font-size:13px">${esc(it.lineName)}</span></td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;white-space:nowrap">${money(it.unitPrice * it.qty)}</td>
      </tr>`,
    )
    .join('');
}

function totalRows(o: Order, staff = false) {
  const fee = o.idCheckFee ?? 0;
  const ship = staff ? o.shipping : o.shipping + fee;
  const rows: [string, string][] = [['Subtotal', money(o.subtotal)]];
  if (o.dealSavings > 0) rows.push([`Deals${o.dealNames.length ? ` (${esc(o.dealNames.join(', '))})` : ''}`, `−${money(o.dealSavings)}`]);
  rows.push(['Shipping', ship > 0 ? money(ship) : 'Free']);
  if (staff && fee > 0) rows.push(['Service fee (ID check)', money(fee)]);
  if (o.cardFee > 0) rows.push(['Card fee', money(o.cardFee)]);
  rows.push(['Sales tax', money(o.tax)]);
  return (
    rows.map(([k, v]) => `<tr><td style="padding:3px 0;color:#555">${k}</td><td style="padding:3px 0;text-align:right">${v}</td></tr>`).join('') +
    `<tr><td style="padding:8px 0;border-top:2px solid #111;font-weight:bold;font-size:17px">Total</td><td style="padding:8px 0;border-top:2px solid #111;text-align:right;font-weight:bold;font-size:17px">${money(o.total)}</td></tr>`
  );
}

const addressLines = (o: Order) => (o.address ? [o.name, o.address.street, `${o.address.city}, ${o.address.state} ${o.address.zip}`] : [o.name]);

function frame(title: string, body: string, shop: Shop) {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f0;font-family:Arial,Helvetica,sans-serif;color:#111">
  <div style="max-width:560px;margin:0 auto;padding:20px">
    <div style="background:${GREEN};color:#fff;padding:18px 20px;border-radius:12px 12px 0 0;font-size:22px;font-weight:bold;letter-spacing:.5px">SMOKE NATION</div>
    <div style="background:#fff;padding:20px;border-radius:0 0 12px 12px">
      <h1 style="font-size:22px;margin:0 0 12px">${title}</h1>
      ${body}
    </div>
    <p style="color:#777;font-size:12px;text-align:center;margin:16px 0">
      Smoke Nation · ${esc(shop.address)}, ${esc(shop.city)}${shop.phone ? ` · ${esc(shop.phone)}` : ''}<br>
      <a href="https://smokenationtx.com" style="color:#777">smokenationtx.com</a> · For adults 21 and older.
    </p>
  </div></body></html>`;
}

export function customerEmail(o: Order, shop: Shop) {
  const body = `
    <p style="font-size:16px;margin:0 0 16px">Thanks, ${esc(o.name.split(' ')[0])}! Your order <b>#${o.number}</b> was placed successfully. We'll email you again when it ships.</p>
    <table style="width:100%;border-collapse:collapse;font-size:15px">${itemRows(o)}</table>
    <table style="width:100%;border-collapse:collapse;font-size:15px;margin-top:10px">${totalRows(o)}</table>
    <h2 style="font-size:16px;margin:20px 0 6px">Shipping to</h2>
    <p style="margin:0;line-height:1.5">${addressLines(o).map(esc).join('<br>')}</p>
    ${o.payment ? `<p style="color:#555;font-size:14px;margin:16px 0 0">Paid by card${o.payment.card ? ` ending ${esc(o.payment.card.slice(-4))}` : ''}.</p>` : ''}
    <p style="color:#555;font-size:14px;margin:16px 0 0">Questions? Reply to this email${shop.phone ? ` or call ${esc(shop.phone)}` : ''}.</p>`;
  return {
    subject: `Your Smoke Nation order #${o.number} is confirmed`,
    html: frame('Order confirmed', body, shop),
    text: [
      `Thanks! Your Smoke Nation order #${o.number} was placed successfully.`,
      '',
      ...o.items.map((it) => `${it.qty} x ${it.name}${it.size ? ` (${it.size})` : ''}  ${money(it.unitPrice * it.qty)}`),
      '',
      `Total: ${money(o.total)}`,
      '',
      'Shipping to:',
      ...addressLines(o),
    ].join('\n'),
  };
}

export function shopEmail(o: Order, shop: Shop) {
  const pay = o.payment
    ? `Paid by card${o.payment.cardType ? ` (${esc(o.payment.cardType)})` : ''}${o.payment.card ? ` ending ${esc(o.payment.card.slice(-4))}` : ''} · Authorize.Net #${esc(o.payment.transId)}${o.payment.test ? ' · TEST' : ''}`
    : 'Not paid by card';
  const body = `
    <p style="font-size:16px;margin:0 0 4px"><b>${esc(o.name)}</b> · ${money(o.total)}</p>
    <p style="margin:0 0 16px;color:#555">${esc(o.email)} · ${esc(o.phone)}</p>
    <div style="border:2px dashed #111;border-radius:8px;padding:12px 14px;margin:0 0 16px">
      <div style="font-size:12px;color:#777;margin-bottom:4px">SHIP TO (4x6 label attached)</div>
      <div style="font-size:17px;line-height:1.45;font-weight:bold">${addressLines(o).map(esc).join('<br>')}</div>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:15px">${itemRows(o)}</table>
    <table style="width:100%;border-collapse:collapse;font-size:15px;margin-top:10px">${totalRows(o, true)}</table>
    ${o.note ? `<p style="background:#fff7df;border:1px solid #f3dc9b;border-radius:8px;padding:10px;margin:16px 0 0"><b>Customer note:</b> ${esc(o.note)}</p>` : ''}
    <p style="color:#555;font-size:14px;margin:16px 0 0">${pay}<br>ID check: ${o.ageCheck === 'passed' ? 'passed (AgeChecker)' : esc(o.ageCheck ?? 'none')}</p>
    <p style="margin:16px 0 0"><a href="https://smokenationtx.com/admin" style="color:${GREEN}">Open Staff → Orders</a></p>`;
  return {
    subject: `New order #${o.number} · ${o.name} · ${money(o.total)}`,
    html: frame(`New order #${o.number}`, body, shop),
    text: [`New order #${o.number}`, `${o.name} · ${o.email} · ${o.phone}`, '', ...addressLines(o), '', ...o.items.map((it) => `${it.qty} x ${it.name}${it.size ? ` (${it.size})` : ''}`), '', `Total ${money(o.total)}`, o.note ? `Note: ${o.note}` : ''].join('\n'),
  };
}

/** 4x6 inch address label (no postage) for the MUNBYN printer. */
export function labelPdf(o: Order, shop: Shop): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: [288, 432], margin: 20 }); // 4x6 in at 72 pt/in
    const parts: Buffer[] = [];
    doc.on('data', (b: Buffer) => parts.push(b)).on('end', () => resolve(Buffer.concat(parts))).on('error', reject);
    doc.font('Helvetica-Bold').fontSize(9).text('FROM', 20, 20);
    doc.font('Helvetica').fontSize(10).text(['Smoke Nation', shop.address, shop.city].join('\n'), 20, 32);
    doc.moveTo(20, 90).lineTo(268, 90).lineWidth(1.5).stroke();
    doc.font('Helvetica-Bold').fontSize(11).text('SHIP TO', 20, 110);
    doc.font('Helvetica-Bold').fontSize(18).text(addressLines(o).join('\n'), 20, 128, { width: 248, lineGap: 3 });
    doc.moveTo(20, 330).lineTo(268, 330).lineWidth(1.5).stroke();
    doc.font('Helvetica').fontSize(10).text(`Order #${o.number}`, 20, 342);
    doc.fontSize(9).fillColor('#444').text(o.items.map((it) => `${it.qty} × ${it.name}${it.size ? ` ${it.size}` : ''}`).join(', '), 20, 358, { width: 248, height: 54, ellipsis: true });
    doc.end();
  });
}

export async function sendOrderEmails(o: Order, shop: Shop, appPassword: string) {
  const transport = nodemailer.createTransport({ service: 'gmail', auth: { user: SHOP_EMAIL, pass: appPassword.replace(/\s/g, '') } });
  const from = `Smoke Nation <${SHOP_EMAIL}>`;
  const c = customerEmail(o, shop);
  const s = shopEmail(o, shop);
  const label = await labelPdf(o, shop);
  const results = await Promise.allSettled([
    transport.sendMail({ from, to: o.email, replyTo: SHOP_EMAIL, ...c }),
    transport.sendMail({ from, to: SHOP_EMAIL, replyTo: o.email, ...s, attachments: [{ filename: `label-${o.number}.pdf`, content: label, contentType: 'application/pdf' }] }),
  ]);
  return results.map((r) => (r.status === 'fulfilled' ? 'sent' : String((r.reason as Error)?.message ?? r.reason)));
}
