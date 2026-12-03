import { useState, useEffect } from 'react';
import { KeyRound } from 'lucide-react';
import { EntityEditModal } from '../../../components/composite/EntityEditModal';
import { FormField } from '../../../components/composite/FormField';
import { PasswordInput } from '../../../components/ui/fields/PasswordInput';
import { Checkbox } from '../../../components/ui/Checkbox';
import { usersApi } from '../../../api/apiservice';
import { toast } from '../../../components/composite/Toast';

export function ResetPasswordModal({ user, isOpen, onClose, onSuccess }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setNewPassword('');
      setConfirmPassword('');
      setMustChangePassword(false);
      setErrors({});
    }
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username || user.email || 'User';

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!newPassword) {
      nextErrors.new_password = 'New password is required.';
    } else if (newPassword.length < 6) {
      nextErrors.new_password = 'Password must be at least 6 characters.';
    }

    if (!confirmPassword) {
      nextErrors.confirm_password = 'Please confirm the new password.';
    } else if (newPassword !== confirmPassword) {
      nextErrors.confirm_password = 'Passwords do not match.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      await usersApi.resetPassword(user.id, {
        new_password: newPassword,
        confirm_password: confirmPassword,
        must_change_password: mustChangePassword,
      });
      toast.success(`Password reset successfully for ${fullName}`);
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error(err?.message || 'Failed to reset password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <EntityEditModal isOpen={isOpen} onClose={onClose}>
      <EntityEditModal.Header
        icon={KeyRound}
        title="Reset User Password"
        subtitle={`Set a new password for ${fullName} (${user.email || `@${user.username}`})`}
        onClose={onClose}
      />
      <form id="reset-password-form" onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
        <EntityEditModal.Body>
          <div className="space-y-4">
            <FormField label="New Password" required error={errors.new_password}>
              <PasswordInput
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setErrors((prev) => ({ ...prev, new_password: null }));
                }}
                placeholder="Enter new password (min 6 characters)"
                autoFocus
              />
            </FormField>

            <FormField label="Confirm New Password" required error={errors.confirm_password}>
              <PasswordInput
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setErrors((prev) => ({ ...prev, confirm_password: null }));
                }}
                placeholder="Re-enter new password"
              />
            </FormField>

            <div className="pt-1">
              <Checkbox
                label="Require user to change password on next login"
                checked={mustChangePassword}
                onChange={(e) => setMustChangePassword(e.target.checked)}
              />
            </div>
          </div>
        </EntityEditModal.Body>
        <EntityEditModal.Footer
          formId="reset-password-form"
          onCancel={onClose}
          submitLabel="Change Password"
          isSubmitting={saving}
        />
      </form>
    </EntityEditModal>
  );
}
