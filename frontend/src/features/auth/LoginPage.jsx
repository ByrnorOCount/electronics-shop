// frontend/src/pages/LoginPage.jsx
import React, { useEffect, useRef, useState } from "react";
import { useAppDispatch } from "../../store/hooks";
import { useLocation, Link, useNavigate } from "react-router-dom";
import { logout, setCredentials } from "./authSlice";
import api from "../../api/axios";
import toast from "react-hot-toast";
import { useAuthActions } from "./useAuthActions";
import GoogleLoginButton from "./components/GoogleLoginButton";
import FacebookLoginButton from "./components/FacebookLoginButton";
import { authService } from "../../api";

const LoginPage = () => {
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const socialLoginStarted = useRef(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [twoFactorLoading, setTwoFactorLoading] = useState(false);

  const dispatch = useAppDispatch();
  const { login } = useAuthActions();
  const navigate = useNavigate(); // Still needed for social login redirect
  const location = useLocation();

  const searchParams = new URLSearchParams(location.search);
  const registrationSuccess = searchParams.get("status") === "registered";
  const socialLoginSuccess = searchParams.get("status") === "success";
  const twoFactorChallenge =
    searchParams.get("status") === "2fa"
      ? searchParams.get("challenge")
      : null;

  const handleVerifyTwoFactor = async (event) => {
    event.preventDefault();
    if (!twoFactorChallenge) return;
    setTwoFactorLoading(true);
    try {
      const payload = {
        challenge: twoFactorChallenge,
        ...(recoveryCode
          ? { recoveryCode }
          : { code: twoFactorCode }),
      };
      const result = await authService.verifyTwoFactor(payload);
      dispatch(setCredentials({ token: result.token, user: result.user }));
      toast.success("Login successful.");
      navigate("/profile");
    } catch (err) {
      toast.error(err.response?.data?.message || "Two-factor verification failed.");
    } finally {
      setTwoFactorLoading(false);
    }
  };

  useEffect(() => {
    // This effect runs when the component mounts. If the URL contains
    // `?status=success`, it means we've returned from a social login.
    if (socialLoginSuccess && !socialLoginStarted.current) {
      socialLoginStarted.current = true;
      dispatch(logout());
      // By setting the token in localStorage, we signal to `checkAuthStatus`
      // that a login is in progress, preventing it from running concurrently.
      localStorage.setItem("token", "social_login_in_progress");

      const fetchUser = async () => {
        try {
          // The browser automatically sends the 'jwt' cookie with this request.
          const response = await api.get("/users/me"); // Use the unified endpoint
          const user = response.data.data;
          // The token is in an httpOnly cookie, so we don't have it here.
          // We pass a placeholder string to satisfy the Redux state.
          dispatch(setCredentials({ token: "social_login", user }));
          toast.success(`Welcome back, ${user.first_name}!`);
          navigate("/profile");
        } catch (err) {
          toast.error("Failed to fetch user profile after social login.");
        } finally {
          // Clean up the temporary token from localStorage.
          localStorage.removeItem("token");
        }
      };

      fetchUser();
    }
    // The dependency array is empty to ensure this runs only once on mount.
    // We read `socialLoginSuccess` inside the effect to avoid re-running on location change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socialLoginSuccess]); // Add socialLoginSuccess to dependency array

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // Login form using EMAIL/PASSWORD (remains the same)
  const handleSubmit = (e) => {
    e.preventDefault();
    login(formData).catch(() => {
      // Optional: Handle component-specific error logic here if needed
    });
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-yellow-50">
      <div className="p-8 bg-white rounded-lg shadow-md w-full max-w-md">
        <h2 className="text-2xl font-bold text-center mb-6">Login</h2>
        {twoFactorChallenge ? (
          <form onSubmit={handleVerifyTwoFactor} className="space-y-4">
            <p className="text-sm text-gray-600">
              Enter the 6-digit code from your authenticator app, or use one recovery code.
            </p>
            <div>
              <label htmlFor="two-factor-code" className="block text-sm text-gray-700">
                Authenticator code
              </label>
              <input
                id="two-factor-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={twoFactorCode}
                onChange={(event) => {
                  setTwoFactorCode(event.target.value);
                  setRecoveryCode("");
                }}
                className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="recovery-code" className="block text-sm text-gray-700">
                Recovery code
              </label>
              <input
                id="recovery-code"
                value={recoveryCode}
                onChange={(event) => {
                  setRecoveryCode(event.target.value);
                  setTwoFactorCode("");
                }}
                className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={twoFactorLoading || (!twoFactorCode && !recoveryCode)}
              className="w-full bg-indigo-600 text-white py-2 rounded-lg hover:bg-indigo-700 disabled:bg-indigo-300"
            >
              Verify and log in
            </button>
          </form>
        ) : (
          <>
        {registrationSuccess && (
          <p className="text-green-600 bg-green-100 p-3 rounded-md text-center mb-4">
            Registration successful! Please log in.
          </p>
        )}

        {/* Original EMAIL/PASS login form */}
        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label htmlFor="login-email" className="block text-gray-700">
              Email
            </label>
            <input
                id="login-email"
              type="email"
              name="email"
              onChange={handleChange}
              required
              className="w-full px-3 py-2 border rounded-lg"
              autoComplete="email"
            />
          </div>
          <div className="mb-6">
            <label htmlFor="login-password" className="block text-gray-700">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              name="password"
              onChange={handleChange}
              required
              className="w-full px-3 py-2 border rounded-lg"
              autoComplete="current-password"
            />
          </div>
          <button
            type="submit"
            className="w-full bg-indigo-600 text-white py-2 rounded-lg hover:bg-indigo-700 disabled:bg-indigo-300"
          >
            Login
          </button>
        </form>

        {/* 2. ADD THE GOOGLE BUTTON HERE */}
        <div className="relative flex py-5 items-center">
          <div className="flex-grow border-t border-gray-300"></div>
          <span className="flex-shrink mx-4 text-gray-500 text-sm">OR</span>
          <div className="flex-grow border-t border-gray-300"></div>
        </div>

        <GoogleLoginButton />
        <FacebookLoginButton />

        <p className="text-center text-sm text-gray-600 mt-4">
          Don't have an account?{" "}
          <Link
            to="/register"
            className="font-medium text-indigo-600 hover:text-indigo-500"
          >
            Register
          </Link>
        </p>
          </>
        )}
      </div>
    </div>
  );
};

export default LoginPage;
