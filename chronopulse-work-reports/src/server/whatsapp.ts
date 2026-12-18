import { parseHhMmToMinutes, type ReportingPeriodDefinition } from './time-schedule.ts';

export interface ConsolidatedReportRow {
  employeeName: string;
  status: 'SUBMITTED' | 'MISSED';
  workDescription: string;
}

export interface WhatsAppDeliveryResult {
  success: boolean;
  providerMessageId?: string;
  errorMessage?: string;
}

function formatCompact12h(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  const h = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${h}:${String(mRaw).padStart(2, '0')}`;
}

function getGreetingForPeriod(submissionTime: string): string {
  const mins = parseHhMmToMinutes(submissionTime);
  if (mins < 12 * 60) return 'Good Morning';
  if (mins < 17 * 60) return 'Good Afternoon';
  return 'Good Evening';
}

function formatTeamReportDate(reportDate: string): {
  weekday: string;
  day: string;
  monthName: string;
  year: string;
} {
  const [year, monthStr, dayStr] = reportDate.split('-');
  const dateObj = new Date(`${reportDate}T12:00:00Z`);
  const weekday = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(dateObj);
  const monthName = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    timeZone: 'UTC',
  }).format(dateObj);

  return {
    weekday,
    day: String(Number(dayStr)),
    monthName: monthName || monthStr,
    year,
  };
}

export function formatConsolidatedWhatsAppMessage(params: {
  period: ReportingPeriodDefinition;
  reportDate: string;
  rows: ConsolidatedReportRow[];
}): string {
  const submitted = params.rows.filter((r) => r.status === 'SUBMITTED');
  const missed = params.rows.filter((r) => r.status === 'MISSED');

  const greeting = getGreetingForPeriod(params.period.submissionTime);
  const { weekday, day, monthName, year } = formatTeamReportDate(params.reportDate);
  const reportTimeRange = `${formatCompact12h(params.period.startTime)} to ${formatCompact12h(params.period.endTime)}`;

  const lines: string[] = [
    `Hi ${greeting} Ma’am.`,
    `@Anagha Ma'am`,
    `Java Back-End Team Report | ${weekday}| ${day} / ${monthName} /${year} |`,
    `Report Time: ${reportTimeRange}`,
    '',
  ];

  if (submitted.length > 0) {
    submitted.forEach((row, idx) => {
      const cleanDesc = row.workDescription.replace(/\s+/g, ' ').trim();
      lines.push(`${idx + 1}. *${row.employeeName}*: ${cleanDesc}`);
    });
  } else {
    lines.push('No employee submissions recorded for this period.');
  }

  if (missed.length > 0) {
    lines.push('');
    lines.push(`*Did Not Submit / Marked MISSED (${missed.length}):*`);
    missed.forEach((row) => {
      lines.push(`- ${row.employeeName}`);
    });
  }

  return lines.join('\n');
}

function isDisallowedPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h === '0.0.0.0' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) {
    return true;
  }
  const match172 = h.match(/^172\.(\d+)\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

export function validateGatewayUrl(rawUrl: string): { valid: boolean; reason?: string; parsed?: URL } {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, reason: 'Gateway URL must use https or http protocol.' };
    }
    if (isDisallowedPrivateHost(parsed.hostname)) {
      return { valid: false, reason: 'Gateway URL cannot target loopback or private network hosts.' };
    }
    return { valid: true, parsed };
  } catch {
    return { valid: false, reason: 'Invalid WHATSAPP_GATEWAY_URL format.' };
  }
}

export function extractWhatsAppInviteCode(value: string): string | null {
  const match = value.match(/chat\.whatsapp\.com\/([A-Za-z0-9]+)/i);
  return match?.[1] ?? null;
}

export function normalizeWhatsAppRecipient(rawTarget: string): {
  kind: 'PHONE' | 'GROUP_ID' | 'INVITE_LINK' | 'EMPTY';
  normalized: string;
  inviteCode: string | null;
} {
  const trimmed = rawTarget.trim();
  if (!trimmed) {
    return { kind: 'EMPTY', normalized: '', inviteCode: null };
  }

  const inviteCode = extractWhatsAppInviteCode(trimmed);
  if (inviteCode) {
    return { kind: 'INVITE_LINK', normalized: trimmed, inviteCode };
  }

  // Group JIDs look like 120363041234567890@g.us
  if (trimmed.includes('@')) {
    return { kind: 'GROUP_ID', normalized: trimmed, inviteCode: null };
  }

  // Detect phone numbers (digits with optional +, spaces, hyphens, parentheses)
  if (/^\+?[\d\s\-()]{10,20}$/.test(trimmed)) {
    const digitsOnly = trimmed.replace(/\D/g, '');
    // Default 10-digit local numbers to country code 91 (India) for WhatsApp E.164 format
    const normalized = digitsOnly.length === 10 ? `91${digitsOnly}` : digitsOnly;
    return { kind: 'PHONE', normalized, inviteCode: null };
  }

  return { kind: 'GROUP_ID', normalized: trimmed, inviteCode: null };
}

export async function dispatchWhatsAppGroupMessage(params: {
  providerMode: 'META_GROUPS_API' | 'WEBHOOK_BRIDGE';
  groupId: string;
  groupName: string;
  messagePayload: string;
  reportDate: string;
  periodCode: string;
}): Promise<WhatsAppDeliveryResult> {
  const target = normalizeWhatsAppRecipient(params.groupId);
  if (target.kind === 'EMPTY') {
    return {
      success: false,
      errorMessage:
        'WhatsApp recipient number or Group ID is not configured. Set it in WhatsApp & Schedule settings.',
    };
  }

  // Official Meta Cloud API strictly requires a phone number or WABA-managed group ID, not a consumer invite link
  if (params.providerMode === 'META_GROUPS_API') {
    if (target.kind === 'INVITE_LINK') {
      return {
        success: false,
        errorMessage:
          'Consumer invite links (chat.whatsapp.com/...) do not grant WhatsApp Business Platform messaging access. Supply a WhatsApp phone number or WABA Group ID.',
      };
    }

    const accessToken = process.env['META_WHATSAPP_ACCESS_TOKEN']?.trim();
    const phoneNumberId = process.env['META_WHATSAPP_PHONE_NUMBER_ID']?.trim();

    if (!accessToken || !phoneNumberId) {
      return {
        success: false,
        errorMessage:
          'Meta WhatsApp Cloud API credentials are not configured (META_WHATSAPP_ACCESS_TOKEN / META_WHATSAPP_PHONE_NUMBER_ID). Message queued for retry.',
      };
    }

    if (!/^\d+$/.test(phoneNumberId)) {
      return {
        success: false,
        errorMessage: 'META_WHATSAPP_PHONE_NUMBER_ID must be a numeric ID.',
      };
    }

    try {
      const endpoint = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: target.kind === 'PHONE' ? 'individual' : 'group',
          to: target.normalized,
          type: 'text',
          text: {
            preview_url: false,
            body: params.messagePayload,
          },
        }),
        signal: AbortSignal.timeout(15000),
      });

      const bodyText = await response.text();
      if (!response.ok) {
        return {
          success: false,
          errorMessage: `Meta WhatsApp API returned HTTP ${response.status}: ${bodyText.slice(0, 240)}`,
        };
      }

      const data = JSON.parse(bodyText) as { messages?: Array<{ id?: string }> };
      const msgId = data?.messages?.[0]?.id;
      if (!msgId) {
        return {
          success: false,
          errorMessage: 'Meta WhatsApp API response did not include a confirmed message ID.',
        };
      }

      return {
        success: true,
        providerMessageId: msgId,
      };
    } catch (error) {
      return {
        success: false,
        errorMessage:
          error instanceof Error ? `Meta API network error: ${error.message}` : 'Meta API request failed',
      };
    }
  }

  // WEBHOOK_BRIDGE mode (compliant self-hosted / BSP gateway)
  const gatewayUrl = process.env['WHATSAPP_GATEWAY_URL']?.trim();
  const gatewayToken = process.env['WHATSAPP_GATEWAY_TOKEN']?.trim();

  if (!gatewayUrl) {
    return {
      success: false,
      errorMessage:
        'WHATSAPP_GATEWAY_URL is not configured in server environment secrets. Message queued for retry.',
    };
  }

  const urlCheck = validateGatewayUrl(gatewayUrl);
  if (!urlCheck.valid || !urlCheck.parsed) {
    return {
      success: false,
      errorMessage: urlCheck.reason ?? 'Invalid gateway URL.',
    };
  }

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (gatewayToken) {
      headers['Authorization'] = `Bearer ${gatewayToken}`;
    }

    const response = await fetch(urlCheck.parsed.toString(), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        recipientType: target.kind === 'PHONE' ? 'individual' : 'group',
        phoneNumber: target.kind === 'PHONE' ? target.normalized : null,
        groupId: target.normalized,
        inviteLink: target.kind === 'INVITE_LINK' ? target.normalized : null,
        inviteCode: target.inviteCode,
        groupName: params.groupName,
        reportDate: params.reportDate,
        periodCode: params.periodCode,
        message: params.messagePayload,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const bodyText = await response.text();
    if (!response.ok) {
      return {
        success: false,
        errorMessage: `Gateway returned HTTP ${response.status}: ${bodyText.slice(0, 240)}`,
      };
    }

    let msgId = `gw-${Date.now()}`;
    try {
      const parsed = JSON.parse(bodyText) as { messageId?: string; id?: string };
      if (parsed.messageId || parsed.id) {
        msgId = String(parsed.messageId || parsed.id);
      }
    } catch {
      // Non-JSON 2xx acknowledgment accepted
    }

    return {
      success: true,
      providerMessageId: msgId,
    };
  } catch (error) {
    return {
      success: false,
      errorMessage:
        error instanceof Error ? `Gateway request error: ${error.message}` : 'Gateway request failed',
    };
  }
}
