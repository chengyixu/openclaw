import {Str} from 'expensify-common';
import {formatE164PhoneNumber, getPhoneNumberWithoutSpecialChars, sanitizePhoneOrEmail} from '@libs/LoginUtils';
import CONST from '@src/CONST';

/**
 * Mirrors the validate function from CloseAccountPage.tsx for unit testing.
 * Tests both reasonForLeaving (required) and phoneOrEmail validation.
 */
const validateCloseAccountForm = (
    values: {reasonForLeaving: string; phoneOrEmail: string},
    storedValue: string,
    translate: (key: string) => string,
    countryCode?: number,
) => {
    const errors: {phoneOrEmail?: string; reasonForLeaving?: string} = {};

    // Validate required fields - both reasonForLeaving and phoneOrEmail are required
    if (!values.reasonForLeaving || !values.reasonForLeaving.trim()) {
        errors.reasonForLeaving = translate('common.error.fieldRequired');
    }
    if (!values.phoneOrEmail || !values.phoneOrEmail.trim()) {
        errors.phoneOrEmail = translate('common.error.fieldRequired');
    }

    // Validate phone/email match
    if (values.phoneOrEmail && storedValue) {
        let isValid = false;

        if (Str.isValidEmail(storedValue)) {
            isValid = sanitizePhoneOrEmail(storedValue) === sanitizePhoneOrEmail(values.phoneOrEmail);
        } else {
            const normalizedStored = formatE164PhoneNumber(getPhoneNumberWithoutSpecialChars(storedValue), countryCode ?? CONST.DEFAULT_COUNTRY_CODE) ?? '';
            const normalizedInput = formatE164PhoneNumber(getPhoneNumberWithoutSpecialChars(values.phoneOrEmail), countryCode ?? CONST.DEFAULT_COUNTRY_CODE) ?? '';
            isValid = normalizedStored === normalizedInput;
        }

        if (!isValid) {
            errors.phoneOrEmail = translate('closeAccountPage.enterYourDefaultContactMethod');
        }
    }

    return errors;
};

describe('CloseAccountPage Validation', () => {
    const mockTranslate = (key: string) => {
        const translations: Record<string, string> = {
            'common.error.fieldRequired': 'This field is required.',
            'closeAccountPage.enterYourDefaultContactMethod': 'Please enter your default contact method',
        };
        return translations[key] ?? key;
    };

    describe('Reason For Leaving Validation (FIX for #85632)', () => {
        it('Should require a reason for leaving', () => {
            const errors = validateCloseAccountForm(
                {reasonForLeaving: '', phoneOrEmail: 'user@example.com'},
                'user@example.com',
                mockTranslate,
            );
            expect(errors.reasonForLeaving).toBe('This field is required.');
        });

        it('Should reject whitespace-only reason', () => {
            const errors = validateCloseAccountForm(
                {reasonForLeaving: '   ', phoneOrEmail: 'user@example.com'},
                'user@example.com',
                mockTranslate,
            );
            expect(errors.reasonForLeaving).toBe('This field is required.');
        });

        it('Should accept a valid reason for leaving', () => {
            const errors = validateCloseAccountForm(
                {reasonForLeaving: 'Switching to another service', phoneOrEmail: 'user@example.com'},
                'user@example.com',
                mockTranslate,
            );
            expect(errors.reasonForLeaving).toBeUndefined();
        });

        it('Should show errors for both fields when both are empty', () => {
            const errors = validateCloseAccountForm(
                {reasonForLeaving: '', phoneOrEmail: ''},
                'user@example.com',
                mockTranslate,
            );
            expect(errors.reasonForLeaving).toBe('This field is required.');
            expect(errors.phoneOrEmail).toBe('This field is required.');
        });
    });

    describe('Phone Number Validation', () => {
        it('Should validate matching phone numbers in different formats', () => {
            const storedPhone = '+1 (234) 567-8901';
            const testCases = ['+1 (234) 567-8901', '+12345678901', '+1 234 567 8901'];
            const countryCode = 1;

            for (const inputPhone of testCases) {
                const errors = validateCloseAccountForm(
                    {reasonForLeaving: 'Leaving', phoneOrEmail: inputPhone},
                    storedPhone,
                    mockTranslate,
                    countryCode,
                );
                expect(errors.phoneOrEmail).toBeUndefined();
            }
        });

        it('Should reject non-matching phone numbers', () => {
            const storedPhone = '+1 (234) 567-8901';
            const wrongNumbers = ['+1 (234) 567-8902', '+1 (555) 123-4567', '+44 20 8759 9036'];
            const countryCode = 1;

            for (const inputPhone of wrongNumbers) {
                const errors = validateCloseAccountForm(
                    {reasonForLeaving: 'Leaving', phoneOrEmail: inputPhone},
                    storedPhone,
                    mockTranslate,
                    countryCode,
                );
                expect(errors.phoneOrEmail).toBe('Please enter your default contact method');
            }
        });

        it('Should handle international phone numbers', () => {
            const storedPhone = '+44 20 8759 9036';
            const validInputs = ['+44 20 8759 9036', '+442087599036', '44 20 8759 9036'];
            const countryCode = 44;

            for (const inputPhone of validInputs) {
                const errors = validateCloseAccountForm(
                    {reasonForLeaving: 'Leaving', phoneOrEmail: inputPhone},
                    storedPhone,
                    mockTranslate,
                    countryCode,
                );
                expect(errors.phoneOrEmail).toBeUndefined();
            }
        });
    });

    describe('Email Validation', () => {
        it('Should validate matching emails with different casing and spacing', () => {
            const storedEmail = 'user@example.com';
            const testCases = ['user@example.com', 'USER@EXAMPLE.COM', ' user@example.com ', 'User@Example.Com'];

            for (const inputEmail of testCases) {
                const errors = validateCloseAccountForm(
                    {reasonForLeaving: 'Leaving', phoneOrEmail: inputEmail},
                    storedEmail,
                    mockTranslate,
                );
                expect(errors.phoneOrEmail).toBeUndefined();
            }
        });

        it('Should reject non-matching emails', () => {
            const storedEmail = 'user@example.com';
            const wrongEmails = ['different@example.com', 'user@different.com', 'user@example.net'];

            for (const inputEmail of wrongEmails) {
                const errors = validateCloseAccountForm(
                    {reasonForLeaving: 'Leaving', phoneOrEmail: inputEmail},
                    storedEmail,
                    mockTranslate,
                );
                expect(errors.phoneOrEmail).toBe('Please enter your default contact method');
            }
        });
    });

    describe('Mixed Validation', () => {
        it('Should reject phone input when stored value is email', () => {
            const storedEmail = 'user@example.com';
            const phoneInput = '+1 (234) 567-8901';

            const errors = validateCloseAccountForm(
                {reasonForLeaving: 'Leaving', phoneOrEmail: phoneInput},
                storedEmail,
                mockTranslate,
            );
            expect(errors.phoneOrEmail).toBe('Please enter your default contact method');
        });

        it('Should reject email input when stored value is phone', () => {
            const storedPhone = '+1 (234) 567-8901';
            const emailInput = 'user@example.com';

            const errors = validateCloseAccountForm(
                {reasonForLeaving: 'Leaving', phoneOrEmail: emailInput},
                storedPhone,
                mockTranslate,
            );
            expect(errors.phoneOrEmail).toBe('Please enter your default contact method');
        });
    });

    describe('Edge Cases', () => {
        it('Should handle empty phone/email inputs', () => {
            const errors = validateCloseAccountForm(
                {reasonForLeaving: 'Leaving', phoneOrEmail: ''},
                'user@example.com',
                mockTranslate,
            );
            expect(errors.phoneOrEmail).toBe('This field is required.');
        });

        it('Should handle invalid phone number formats', () => {
            const storedPhone = '+1 (234) 567-8901';
            const invalidInputs = ['invalid-phone', '123', 'not-a-number'];

            for (const inputPhone of invalidInputs) {
                const errors = validateCloseAccountForm(
                    {reasonForLeaving: 'Leaving', phoneOrEmail: inputPhone},
                    storedPhone,
                    mockTranslate,
                );
                expect(errors.phoneOrEmail).toBe('Please enter your default contact method');
            }
        });
    });
});
