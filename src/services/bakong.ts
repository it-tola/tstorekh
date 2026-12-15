import { createRequire } from 'module';
import QRCode from 'qrcode';

const require = createRequire(import.meta.url);
const { BakongKHQR, khqrData, MerchantInfo } = require('bakong-khqr') as {
  BakongKHQR: new () => {
    generateMerchant: (info: unknown) => {
      status?: { code?: number; message?: string };
      data?: { qr: string; md5: string } | null;
    };
  } & {
    verify: (qr: string) => { isValid: boolean };
    decode: (qr: string) => { status?: { code?: number }; data?: Record<string, unknown> };
  };
  khqrData: { currency: { khr: number; usd: number } };
  MerchantInfo: new (
    bakongAccountID: string,
    merchantName: string,
    merchantCity: string,
    merchantID: string,
    acquiringBank: string,
    optional?: Record<string, unknown>,
  ) => unknown;
};

const StaticBakongKHQR = BakongKHQR as unknown as {
  verify: (qr: string) => { isValid: boolean };
  decode: (qr: string) => { status?: { code?: number }; data?: Record<string, unknown> };
};

export interface KhqrMerchantConfig {
  bakongAccountId: string;
  merchantName: string;
  merchantCity: string;
  merchantId: string;
  acquiringBank: string;
}

export function getBakongMerchantConfig(override?: Partial<KhqrMerchantConfig>): KhqrMerchantConfig {
  return {
    bakongAccountId: override?.bakongAccountId || process.env['BAKONG_ACCOUNT_ID'] || 'angkormart@aclb',
    merchantName: override?.merchantName || process.env['BAKONG_MERCHANT_NAME'] || 'AngkorMart Cambodia',
    merchantCity: override?.merchantCity || process.env['BAKONG_MERCHANT_CITY'] || 'Phnom Penh',
    merchantId: override?.merchantId || process.env['BAKONG_MERCHANT_ID'] || 'AMKH0001',
    acquiringBank: override?.acquiringBank || process.env['BAKONG_ACQUIRING_BANK'] || 'ACLEDA Bank Plc.',
  };
}

export async function generateOrderKhqr(params: {
  amountKhr: number;
  orderNumber: string;
  expiresAt: Date;
  merchantOverride?: Partial<KhqrMerchantConfig>;
}): Promise<{
  qrString: string;
  md5: string;
  qrSvgDataUrl: string;
  merchantName: string;
  merchantAccount: string;
  acquiringBank: string;
  crcValid: boolean;
}> {
  const cfg = getBakongMerchantConfig(params.merchantOverride);
  const amount = Math.max(100, Math.round(params.amountKhr));

  const merchantInfo = new MerchantInfo(
    cfg.bakongAccountId,
    cfg.merchantName.slice(0, 25),
    cfg.merchantCity.slice(0, 15),
    cfg.merchantId,
    cfg.acquiringBank,
    {
      currency: khqrData.currency.khr,
      amount,
      billNumber: params.orderNumber.slice(0, 25),
      storeLabel: 'AngkorMart Online',
      terminalLabel: 'WEB-KHQR',
      expirationTimestamp: params.expiresAt.getTime(),
    },
  );

  const sdk = new BakongKHQR();
  const response = sdk.generateMerchant(merchantInfo);

  if (!response?.data?.qr || !response?.data?.md5) {
    throw new Error(response?.status?.message || 'Unable to generate valid KHQR payload');
  }

  const crcCheck = StaticBakongKHQR.verify(response.data.qr);
  if (!crcCheck?.isValid) {
    throw new Error('Generated KHQR failed EMV CRC16 integrity verification');
  }

  const qrSvgDataUrl = await QRCode.toDataURL(response.data.qr, {
    width: 320,
    margin: 2,
    color: {
      dark: '#111827',
      light: '#FFFFFF',
    },
  });

  return {
    qrString: response.data.qr,
    md5: response.data.md5,
    qrSvgDataUrl,
    merchantName: cfg.merchantName,
    merchantAccount: cfg.bakongAccountId,
    acquiringBank: cfg.acquiringBank,
    crcValid: true,
  };
}

export async function renderQrDataUrl(qrString: string): Promise<string> {
  return QRCode.toDataURL(qrString, {
    width: 320,
    margin: 2,
    color: { dark: '#111827', light: '#FFFFFF' },
  });
}

export function decodeAndVerifyKhqr(qrString: string) {
  const verified = StaticBakongKHQR.verify(qrString);
  const decoded = StaticBakongKHQR.decode(qrString);
  return {
    isValid: Boolean(verified?.isValid),
    decoded: decoded?.data || null,
  };
}

export interface BakongVerifyResult {
  verified: boolean;
  gatewayConfigured: boolean;
  status: 'PAID' | 'PENDING' | 'UNCONFIGURED';
  httpStatus: number;
  message: string;
  txHash?: string;
  fromAccountId?: string;
  amount?: number;
  currency?: string;
  rawResponse: Record<string, unknown>;
}

/**
 * Queries the official National Bank of Cambodia Bakong Open API
 * `/v1/check_transaction_by_md5` using server-side credentials.
 * Never fabricates payment success when credentials are missing or unpaid.
 */
export async function verifyBakongTransactionByMd5(params: {
  md5: string;
  expectedAmountKhr: number;
  expectedAccountId: string;
}): Promise<BakongVerifyResult> {
  const apiUrl = (process.env['BAKONG_API_URL'] || 'https://api-bakong.nbc.gov.kh').replace(/\/$/, '');
  const apiToken = (process.env['BAKONG_API_TOKEN'] || '').trim();

  if (!apiToken) {
    return {
      verified: false,
      gatewayConfigured: false,
      status: 'UNCONFIGURED',
      httpStatus: 503,
      message:
        'Bakong Open API token (BAKONG_API_TOKEN) is not configured on the server. Add your official NBC Bakong token in environment secrets to verify live transactions.',
      rawResponse: { error: 'BAKONG_API_TOKEN_NOT_CONFIGURED' },
    };
  }

  try {
    const response = await fetch(`${apiUrl}/v1/check_transaction_by_md5`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiToken}`,
      },
      body: JSON.stringify({ md5: params.md5 }),
    });

    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const responseCode =
      typeof data['responseCode'] === 'number'
        ? data['responseCode']
        : typeof (data['status'] as Record<string, unknown> | undefined)?.['code'] === 'number'
          ? ((data['status'] as Record<string, unknown>)['code'] as number)
          : -1;

    const txData = (data['data'] as Record<string, unknown> | undefined) || null;

    if (response.ok && responseCode === 0 && txData) {
      const txAmount = Number(txData['amount'] ?? 0);
      const txCurrency = String(txData['currency'] ?? '').toUpperCase();
      const txToAccount = String(txData['toAccountId'] ?? '');
      const txHash = String(txData['hash'] ?? txData['externalRef'] ?? '');
      const fromAccountId = String(txData['fromAccountId'] ?? '');

      const amountMatches = Math.round(txAmount) === Math.round(params.expectedAmountKhr);
      const currencyMatches = txCurrency === 'KHR';
      const accountMatches =
        !txToAccount || txToAccount.toLowerCase() === params.expectedAccountId.toLowerCase();

      if (!amountMatches || !currencyMatches || !accountMatches) {
        return {
          verified: false,
          gatewayConfigured: true,
          status: 'PENDING',
          httpStatus: response.status,
          message: `Transaction mismatch detected (amount=${txAmount} ${txCurrency}, to=${txToAccount}).`,
          rawResponse: data,
        };
      }

      return {
        verified: true,
        gatewayConfigured: true,
        status: 'PAID',
        httpStatus: response.status,
        message: 'Verified with National Bank of Cambodia Bakong Open API',
        txHash,
        fromAccountId,
        amount: txAmount,
        currency: txCurrency,
        rawResponse: data,
      };
    }

    return {
      verified: false,
      gatewayConfigured: true,
      status: 'PENDING',
      httpStatus: response.status,
      message:
        String(data['responseMessage'] || '') ||
        String((data['status'] as Record<string, unknown> | undefined)?.['message'] || '') ||
        'Transaction not yet settled on Bakong',
      rawResponse: data,
    };
  } catch (err) {
    return {
      verified: false,
      gatewayConfigured: true,
      status: 'PENDING',
      httpStatus: 502,
      message: err instanceof Error ? err.message : 'Network error contacting Bakong Open API',
      rawResponse: { error: err instanceof Error ? err.message : 'UNKNOWN_ERROR' },
    };
  }
}
