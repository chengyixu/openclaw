"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectSecret = detectSecret;
exports.isTrackedByGit = isTrackedByGit;
const SECRET_KEY_PATTERNS = [
    { pattern: /API[_-]?KEY/i, reason: 'API key detected', severity: 'high' },
    { pattern: /API[_-]?SECRET/i, reason: 'API secret detected', severity: 'high' },
    { pattern: /SECRET[_-]?KEY/i, reason: 'Secret key detected', severity: 'high' },
    { pattern: /ACCESS[_-]?KEY/i, reason: 'Access key detected', severity: 'high' },
    { pattern: /ACCESS[_-]?TOKEN/i, reason: 'Access token detected', severity: 'high' },
    { pattern: /AUTH[_-]?TOKEN/i, reason: 'Auth token detected', severity: 'high' },
    { pattern: /PRIVATE[_-]?KEY/i, reason: 'Private key detected', severity: 'high' },
    { pattern: /^PASSWORD$/i, reason: 'Password detected', severity: 'high' },
    { pattern: /DB[_-]?PASSWORD/i, reason: 'Database password detected', severity: 'high' },
    { pattern: /DATABASE[_-]?URL/i, reason: 'Database URL (may contain credentials)', severity: 'high' },
    { pattern: /MONGO[_-]?URI/i, reason: 'MongoDB URI (may contain credentials)', severity: 'high' },
    { pattern: /REDIS[_-]?URL/i, reason: 'Redis URL (may contain credentials)', severity: 'medium' },
    { pattern: /AWS[_-]?SECRET/i, reason: 'AWS secret detected', severity: 'high' },
    { pattern: /STRIPE[_-]?(SECRET|KEY)/i, reason: 'Stripe credential detected', severity: 'high' },
    { pattern: /SENDGRID/i, reason: 'SendGrid credential detected', severity: 'medium' },
    { pattern: /TWILIO/i, reason: 'Twilio credential detected', severity: 'medium' },
    { pattern: /GITHUB[_-]?TOKEN/i, reason: 'GitHub token detected', severity: 'high' },
    { pattern: /NPM[_-]?TOKEN/i, reason: 'npm token detected', severity: 'high' },
    { pattern: /JWT[_-]?SECRET/i, reason: 'JWT secret detected', severity: 'high' },
    { pattern: /ENCRYPTION[_-]?KEY/i, reason: 'Encryption key detected', severity: 'high' },
    { pattern: /SIGNING[_-]?KEY/i, reason: 'Signing key detected', severity: 'high' },
    { pattern: /CLIENT[_-]?SECRET/i, reason: 'Client secret detected', severity: 'high' },
    { pattern: /WEBHOOK[_-]?SECRET/i, reason: 'Webhook secret detected', severity: 'medium' },
    { pattern: /PASSWD/i, reason: 'Password field detected', severity: 'high' },
    { pattern: /CREDENTIAL/i, reason: 'Credential field detected', severity: 'high' },
    { pattern: /TOKEN$/i, reason: 'Token field detected', severity: 'medium' },
];
const SECRET_VALUE_PATTERNS = [
    { pattern: /^sk[_-](?:live|test)[_-]/i, reason: 'Stripe secret key format', severity: 'high' },
    { pattern: /^pk[_-](?:live|test)[_-]/i, reason: 'Stripe publishable key format', severity: 'medium' },
    { pattern: /^ghp_[a-zA-Z0-9]{36}/, reason: 'GitHub personal access token', severity: 'high' },
    { pattern: /^gho_[a-zA-Z0-9]{36}/, reason: 'GitHub OAuth token', severity: 'high' },
    { pattern: /^ghu_[a-zA-Z0-9]{36}/, reason: 'GitHub user-to-server token', severity: 'high' },
    { pattern: /^ghs_[a-zA-Z0-9]{36}/, reason: 'GitHub server-to-server token', severity: 'high' },
    { pattern: /^npm_[a-zA-Z0-9]{36}/, reason: 'npm access token', severity: 'high' },
    { pattern: /^AKIA[A-Z0-9]{16}/, reason: 'AWS Access Key ID', severity: 'high' },
    { pattern: /^xox[bpsar]-/, reason: 'Slack token', severity: 'high' },
    { pattern: /^SG\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/, reason: 'SendGrid API key', severity: 'high' },
    { pattern: /^ya29\./, reason: 'Google OAuth token', severity: 'high' },
    { pattern: /^eyJ[a-zA-Z0-9_-]+\.eyJ[a-zA-Z0-9_-]+/, reason: 'JWT token', severity: 'high' },
    { pattern: /^-----BEGIN (?:RSA |EC |DSA )?PRIVATE KEY-----/, reason: 'Private key PEM', severity: 'high' },
    { pattern: /^mongodb(\+srv)?:\/\/[^:]+:[^@]+@/, reason: 'MongoDB connection string with credentials', severity: 'high' },
    { pattern: /^postgres(?:ql)?:\/\/[^:]+:[^@]+@/, reason: 'PostgreSQL connection string with credentials', severity: 'high' },
    { pattern: /^mysql:\/\/[^:]+:[^@]+@/, reason: 'MySQL connection string with credentials', severity: 'high' },
    { pattern: /^redis:\/\/[^:]*:[^@]+@/, reason: 'Redis connection string with credentials', severity: 'high' },
];
/**
 * Scan an env entry for potential secrets.
 */
function detectSecret(key, value) {
    // Skip empty values or placeholder values
    if (!value || value === '' || value === 'your_value_here' || value === 'xxx' || value === 'changeme') {
        return null;
    }
    // Check key patterns
    for (const { pattern, reason, severity } of SECRET_KEY_PATTERNS) {
        if (pattern.test(key)) {
            return { key, value: maskValue(value), reason, severity };
        }
    }
    // Check value patterns
    for (const { pattern, reason, severity } of SECRET_VALUE_PATTERNS) {
        if (pattern.test(value)) {
            return { key, value: maskValue(value), reason, severity };
        }
    }
    return null;
}
/**
 * Mask a secret value for display (show first 4 chars, then asterisks).
 */
function maskValue(value) {
    if (value.length <= 4) {
        return '****';
    }
    return value.slice(0, 4) + '*'.repeat(Math.min(value.length - 4, 20));
}
/**
 * Check if a .env file is tracked by git (i.e., potentially committed).
 */
function isTrackedByGit(filePath) {
    try {
        const { execSync } = require('child_process');
        const result = execSync(`git ls-files --error-unmatch "${filePath}" 2>/dev/null`, {
            encoding: 'utf-8',
            stdio: ['pipe', 'pipe', 'pipe'],
        });
        return result.trim().length > 0;
    }
    catch {
        return false;
    }
}
//# sourceMappingURL=secrets.js.map