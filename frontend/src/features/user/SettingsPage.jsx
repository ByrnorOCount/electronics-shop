import React, { useState, useEffect } from "react";
import { useAppSelector, useAppDispatch } from "../../store/hooks";
import { useForm } from "react-hook-form";
import Icon from "../../components/ui/Icon";
import Spinner from "../../components/ui/Spinner";
import { useUserActions } from "./useUserActions";
import api from "../../api/axios";
import { authService } from "../../api";
import toast from "react-hot-toast";

export default function SettingsPage() {
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((state) => state.auth);
  const { updateProfile, changePassword, isLoading, error } = useUserActions();

  // --- Profile Update Form (using react-hook-form) ---
  const {
    register: registerProfile,
    handleSubmit: handleProfileSubmit,
    formState: { errors: profileErrors, isDirty: isProfileDirty },
    reset: resetProfileForm,
  } = useForm({
    defaultValues: {
      first_name: user?.first_name || "",
      last_name: user?.last_name || "",
      email: user?.email || "",
    },
  });

  // --- Password Change Form (using react-hook-form) ---
  const {
    register: registerPassword,
    handleSubmit: handlePasswordSubmit, // Renamed to avoid conflict
    formState: { errors: passwordErrors },
    reset: resetPasswordForm,
    watch: watchPassword, // Renamed to avoid conflict
  } = useForm();

  // State for password visibility toggles
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [socialAccounts, setSocialAccounts] = useState([]);
  const [socialAccountsLoading, setSocialAccountsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    authService
      .getSocialAccounts()
      .then((accounts) => {
        if (active) setSocialAccounts(accounts);
      })
      .catch(() => {
        if (active) setSocialAccounts([]);
      })
      .finally(() => {
        if (active) setSocialAccountsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUnlinkSocialAccount = async (provider) => {
    try {
      await authService.unlinkSocialAccount(provider);
      setSocialAccounts((accounts) =>
        accounts.filter((account) => account.provider !== provider)
      );
      toast.success(`${provider} account unlinked.`);
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          `Could not unlink ${provider}.`
      );
    }
  };

  useEffect(() => {
    // When user data is loaded or changed, reset the form with the new default values.
    if (user) {
      resetProfileForm({
        first_name: user.first_name || "",
        last_name: user.last_name || "",
        email: user.email || "",
      });
    }
  }, [user, resetProfileForm]);

  const onProfileFormSubmit = async (data) => {
    await updateProfile(data);
  };

  const onPasswordFormSubmit = async (data) => {
    const success = await changePassword({
      currentPassword: data.currentPassword,
      newPassword: data.newPassword,
    });
    if (success) {
      resetPasswordForm();
    }
  };

  if (!user) {
    return (
      <main className="flex-grow flex justify-center items-center py-12">
        <div className="text-center">
          <Spinner size={10} />
        </div>
      </main>
    );
  }

  return (
    <main className="flex-grow max-w-6xl mx-auto px-4 py-12 w-full">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">Login & Security</h1>

        {/* Login & Security Section */}
        <div className="bg-white p-8 rounded-lg shadow-md">
          <p className="text-sm text-gray-600 mb-6">
            Manage your personal information and password.
          </p>

          {/* Profile Information Form */}
          <form
            onSubmit={handleProfileSubmit(onProfileFormSubmit)}
            className="space-y-6 border-b pb-8 mb-8"
          >
            <h3 className="text-lg font-medium text-gray-900">
              Personal Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label
                  htmlFor="first_name"
                  className="block text-sm font-medium text-gray-700"
                >
                  First Name
                </label>
                <input
                  type="text"
                  id="first_name"
                  {...registerProfile("first_name")}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                />
                {profileErrors.first_name && (
                  <p className="text-sm text-red-600 mt-1">
                    {profileErrors.first_name.message}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="last_name"
                  className="block text-sm font-medium text-gray-700"
                >
                  Last Name
                </label>
                <input
                  type="text"
                  id="last_name"
                  {...registerProfile("last_name")}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                />
                {profileErrors.last_name && (
                  <p className="text-sm text-red-600 mt-1">
                    {profileErrors.last_name.message}
                  </p>
                )}
              </div>
            </div>
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-gray-700"
              >
                Email Address
              </label>
              <input
                type="email"
                id="email"
                {...registerProfile("email", {
                  pattern: {
                    value: /^\S+@\S+$/i,
                    message: "Entered value does not match email format",
                  },
                })}
                className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
              />
              {profileErrors.email && (
                <p className="text-sm text-red-600 mt-1">
                  {profileErrors.email.message}
                </p>
              )}
            </div>
            <div className="flex items-center justify-between">
              <div className="flex-grow">
                {error && (
                  <p className="text-sm text-red-600">{error.message}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={isLoading || !isProfileDirty}
                className="px-6 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:bg-indigo-400 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <div className="flex items-center gap-2">
                    <Spinner size={4} className="text-white" />
                    <span>Saving...</span>
                  </div>
                ) : (
                  "Save Changes"
                )}
              </button>
            </div>
          </form>

          <section className="border-b pb-8 mb-8">
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              Connected social accounts
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              Link a provider only from this authenticated settings page.
            </p>
            {socialAccountsLoading ? (
              <Spinner size={5} />
            ) : (
              <div className="space-y-3">
                {["google", "facebook"].map((provider) => {
                  const connected = socialAccounts.some(
                    (account) => account.provider === provider
                  );
                  const linkBaseUrl = String(api.defaults.baseURL).replace(
                    /\/api\/?$/,
                    ""
                  );

                  return (
                    <div
                      key={provider}
                      className="flex items-center justify-between rounded-md border px-4 py-3"
                    >
                      <span className="font-medium capitalize">{provider}</span>
                      {connected ? (
                        <button
                          type="button"
                          onClick={() => handleUnlinkSocialAccount(provider)}
                          className="text-sm font-medium text-red-600 hover:text-red-700"
                        >
                          Unlink
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            window.location.assign(
                              `${linkBaseUrl}/api/auth/${provider}/link`
                            );
                          }}
                          className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
                        >
                          Connect
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Change Password Form */}
          <form
            onSubmit={handlePasswordSubmit(onPasswordFormSubmit)}
            className="space-y-6"
          >
            <h3 className="text-lg font-medium text-gray-900">
              Change Password
            </h3>
            {/* Visually hidden username field for accessibility and password managers */}
            <input
              type="text"
              autoComplete="username"
              value={user?.email || ""}
              readOnly
              className="sr-only"
            />

            <div>
              <label
                htmlFor="currentPassword"
                className="block text-sm font-medium text-gray-700"
              >
                Current Password
              </label>
              <div className="relative mt-1">
                <input
                  type={showCurrentPassword ? "text" : "password"}
                  id="currentPassword"
                  {...registerPassword("currentPassword", {
                    required: "Current password is required",
                  })}
                  className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-500"
                >
                  <Icon
                    name={showCurrentPassword ? "eye" : "eye-off"}
                    className="h-5 w-5"
                  />
                </button>
              </div>
              {passwordErrors.currentPassword && (
                <p className="text-sm text-red-600 mt-1">
                  {passwordErrors.currentPassword.message}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="newPassword"
                className="block text-sm font-medium text-gray-700"
              >
                New Password
              </label>
              <div className="relative mt-1">
                <input
                  type={showNewPassword ? "text" : "password"}
                  id="newPassword"
                  {...registerPassword("newPassword", {
                    required: "New password is required",
                    minLength: {
                      value: 8,
                      message: "Password must be at least 8 characters",
                    },
                    pattern: {
                      value:
                        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/,
                      message:
                        "Password must include uppercase, lowercase, number, and special character.",
                    },
                  })}
                  className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-500"
                >
                  <Icon
                    name={showNewPassword ? "eye" : "eye-off"}
                    className="h-5 w-5"
                  />
                </button>
              </div>
              {passwordErrors.newPassword && (
                <p className="text-sm text-red-600 mt-1">
                  {passwordErrors.newPassword.message}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-sm font-medium text-gray-700"
              >
                Confirm New Password
              </label>
              <div className="relative mt-1">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  id="confirmPassword"
                  {...registerPassword("confirmPassword", {
                    required: "Please confirm your new password",
                    validate: (value) =>
                      value === watchPassword("newPassword") ||
                      "The passwords do not match",
                  })}
                  className="block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-500"
                >
                  <Icon
                    name={showConfirmPassword ? "eye" : "eye-off"}
                    className="h-5 w-5"
                  />
                </button>
              </div>
              {passwordErrors.confirmPassword && (
                <p className="text-sm text-red-600 mt-1">
                  {passwordErrors.confirmPassword.message}
                </p>
              )}
            </div>
            <div className="flex items-center justify-between">
              <div className="flex-grow">
                {error && (
                  <p className="text-sm text-red-600">{error.message}</p>
                )}
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="px-6 py-2 bg-gray-700 text-white rounded-md hover:bg-gray-800 disabled:bg-gray-400 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <div className="flex items-center gap-2">
                    <Spinner size={4} className="text-white" />
                    <span>Saving...</span>
                  </div>
                ) : (
                  "Change Password"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}
