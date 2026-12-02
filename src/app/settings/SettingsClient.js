"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, DatePicker, Radio, Select, Switch, message } from "antd";
import { Edit2Icon, User, Bell, Shield, Trash2, UserX, GraduationCap, CheckCircle2, Clock, XCircle, Palette, Sparkles } from "lucide-react";
import { AI_TRANSLATION_LANGUAGES, getAiTranslatePreference, setAiTranslatePreference } from "@/utils/aiTranslation";
import Input from "@/components/ui/input";
import DefaultLayout from "@/layouts/DefaultLayout";
import dayjs from "dayjs";
import { useAuthContext } from "@/contexts/Support";
import { useTheme } from "@/contexts/themeContext";
import {
  updateProfile,
  updateAvatar,
  updateCover,
  deleteAccount,
  resendVerificationEmail,
  getCurrentUser,
  getUserProfile,
  getNotificationSettings,
  updateNotificationSettings,
  getBlockedUsers,
  unblockUser,
  getStudentVerificationStatus,
  submitStudentVerification,
  uploadFile,
} from "@/app/Api";
import axiosInstance from "@/services/api/AxiosCustom";

const CLASS_GRADES = ["10", "11", "12"];
const CLASS_MAJORS = ["Toán", "Lý", "Hóa", "Sinh", "Tin", "Văn", "Sử", "Địa", "Anh", "Nga"];
// "10 Toán" / "10toán" -> { grade: "10", major: "Toán" }
const parseClassName = (value) => {
  const v = (value || "").trim();
  const gm = v.match(/^(10|11|12)/);
  const rest = v.replace(/^(10|11|12)\s*/, "").toLowerCase();
  const major = CLASS_MAJORS.find((m) => m.toLowerCase() === rest) || "";
  return { grade: gm ? gm[1] : "", major };
};
import TwoFactorSettings from "@/components/settings/TwoFactorSettings";
import DeviceSessions from "@/components/settings/DeviceSessions";
import PasskeySettings from "@/components/settings/PasskeySettings";

export default function SettingsClient({ initialUser, hasAuthError }) {
  const { currentUser, setCurrentUser, loggedIn, userToken, setUserToken } =
    useAuthContext();
  const { theme, changeTheme } = useTheme();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => searchParams.get("tab") || "profile");
  const [aiTranslateLang, setAiTranslateLang] = useState(() => getAiTranslatePreference());
  const [loading, setLoading] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [errors, setErrors] = useState({});
  // { required_points, unlocked }: emoji / decorative letters in the display
  // name unlock at the Pro tier (from the own profile's theme_editor).
  const [fancyName, setFancyName] = useState(null);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [blockedUsersLoading, setBlockedUsersLoading] = useState(false);
  const [unblockingId, setUnblockingId] = useState(null);
  const [kycStatus, setKycStatus] = useState(null);
  const [kycLoading, setKycLoading] = useState(false);
  const [kycSubmitting, setKycSubmitting] = useState(false);
  const [selfieFile, setSelfieFile] = useState(null);
  const [cardFile, setCardFile] = useState(null);
  const [selfiePreview, setSelfiePreview] = useState(null);
  const [cardPreview, setCardPreview] = useState(null);

  useEffect(() => {
    if (activeTab !== "student-kyc") return;
    let cancelled = false;
    setKycLoading(true);
    getStudentVerificationStatus()
      .then((res) => { if (!cancelled) setKycStatus(res.data); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setKycLoading(false); });
    return () => { cancelled = true; };
  }, [activeTab]);

  const handleKycFileChange = (e, type) => {
    const file = e.target.files[0];
    if (!file) return;
    const preview = URL.createObjectURL(file);
    if (type === "selfie") { setSelfieFile(file); setSelfiePreview(preview); }
    else { setCardFile(file); setCardPreview(preview); }
  };

  const handleKycSubmit = async () => {
    if (!selfieFile || !cardFile) {
      message.warning("Vui lòng chọn cả ảnh selfie và thẻ học sinh.");
      return;
    }
    setKycSubmitting(true);
    try {
      const uid = (currentUser || initialUser)?.id;
      const selfieForm = new FormData(); selfieForm.append("file", selfieFile); selfieForm.append("uid", uid);
      const cardForm = new FormData(); cardForm.append("file", cardFile); cardForm.append("uid", uid);
      const [selfieRes, cardRes] = await Promise.all([uploadFile(selfieForm), uploadFile(cardForm)]);
      const toFullUrl = (res) => {
        const path = res.data?.path || res.data?.url || res.data?.file_url;
        if (!path) return null;
        if (path.startsWith("http")) return path;
        return `${process.env.NEXT_PUBLIC_API_URL}${path}`;
      };
      const selfieUrl = toFullUrl(selfieRes);
      const cardUrl = toFullUrl(cardRes);
      await submitStudentVerification({ selfie_url: selfieUrl, student_card_url: cardUrl });
      message.success("Gửi yêu cầu xác minh thành công! Admin sẽ xét duyệt trong 24 giờ.");
      const res = await getStudentVerificationStatus();
      setKycStatus(res.data);
      setSelfieFile(null); setCardFile(null); setSelfiePreview(null); setCardPreview(null);
    } catch (err) {
      message.error(err?.response?.data?.message || "Gửi yêu cầu thất bại. Vui lòng thử lại.");
    } finally {
      setKycSubmitting(false);
    }
  };

  useEffect(() => {
    if (activeTab !== "blocked") return;
    let cancelled = false;
    setBlockedUsersLoading(true);
    getBlockedUsers()
      .then((res) => {
        if (!cancelled) setBlockedUsers(res.data || []);
      })
      .catch(() => {
        if (!cancelled) message.error("Không thể tải danh sách người dùng đã chặn");
      })
      .finally(() => {
        if (!cancelled) setBlockedUsersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  const handleUnblock = async (userId) => {
    setUnblockingId(userId);
    try {
      await unblockUser(userId);
      setBlockedUsers((prev) => prev.filter((u) => u.id !== userId));
      message.success("Đã bỏ chặn người dùng");
    } catch (error) {
      message.error("Không thể bỏ chặn, vui lòng thử lại");
    } finally {
      setUnblockingId(null);
    }
  };

  // Handle authentication check on client-side to avoid redirect loops
  useEffect(() => {
    // Only redirect if we don't have initialUser and we're not logged in
    // Give it a small delay to allow cookies to be set after login redirect
    if ((hasAuthError || !initialUser) && !currentUser && !loggedIn) {
      const timer = setTimeout(() => {
        // Double check after delay
        if (!currentUser && !loggedIn) {
          router.push("/login?continue=/settings");
        }
      }, 100);

      return () => clearTimeout(timer);
    }
  }, [hasAuthError, initialUser, currentUser, loggedIn, router]);

  // Get user from initialUser or currentUser
  const userData = initialUser || currentUser;

  // Calculate if user can change username (must be 30 days since last change)
  const canChangeUsername = useMemo(() => {
    if (!userData?.profile?.last_username_change) {
      return true; // Never changed username, can change
    }

    const lastChange = new Date(userData.profile.last_username_change);
    const now = new Date();
    const daysSinceLastChange = Math.floor(
      (now - lastChange) / (1000 * 60 * 60 * 24)
    );
    const daysRemaining = 30 - daysSinceLastChange;

    return {
      canChange: daysSinceLastChange >= 30,
      daysRemaining: daysRemaining > 0 ? daysRemaining : 0,
      daysSinceLastChange,
    };
  }, [userData?.profile?.last_username_change]);

  // Form data state
  const [data, setData] = useState({
    // Profile settings
    username: "",
    email: "",
    gender: "male",
    location: "",
    class_name: "",
    bio: "",
    // Account settings
    full_name: "",
    date_of_birth: null,
    language: "vi",
    // Notification settings
    notification_level: "all",
    email_contact: true,
    email_marketing: true,
    email_social: true,
    email_security: true, // Always true, cannot be changed
    chat_read_receipts: true,
    hide_email: false,
    // Delete account
    password: "",
    confirm_text: "",
  });

  // Load form data from /v1.0/user endpoint
  useEffect(() => {
    const loadUserData = async () => {
      try {
        const userResponse = await getCurrentUser();
        const userData = userResponse?.data || userResponse;

        if (userData && userData.username) {
          // Fetch full profile data
          let profileData = null;
          try {
            const profileResponse = await getUserProfile(userData.username);
            profileData = profileResponse?.data || profileResponse;
          } catch (error) {
            console.error("Error fetching profile data:", error);
          }

          setFancyName(profileData?.profile?.theme_editor?.fancy_name || null);

          // Merge user and profile data
          const fullUser = {
            ...userData,
            profile: profileData?.profile || userData.profile,
          };

          // Update currentUser if not set
          if (!currentUser || currentUser.username !== fullUser.username) {
            setCurrentUser(fullUser);
          }

          // Update form data
          setData({
            username: fullUser?.username || "",
            email: fullUser?.email || "",
            gender:
              fullUser?.profile?.gender?.toLowerCase() === "male"
                ? "male"
                : fullUser?.profile?.gender?.toLowerCase() === "female"
                  ? "female"
                  : "male",
            location: fullUser?.profile?.location || "",
            class_name: fullUser?.profile?.class_name || "",
            bio: fullUser?.profile?.bio || "",
            full_name: fullUser?.profile?.profile_name || "",
            date_of_birth:
              fullUser?.profile?.birthday_raw || fullUser?.profile?.birthday
                ? (() => {
                  const birthDate =
                    fullUser.profile.birthday_raw ||
                    fullUser.profile.birthday;
                  const parsed = dayjs(birthDate);
                  return parsed.isValid() ? parsed : null;
                })()
                : null,
            language: "vi",
            notification_level: "all",
            email_contact: true,
            email_marketing: true,
            email_social: true,
            email_security: true,
            hide_email: fullUser?.hide_email ?? false,
            password: "",
            confirm_text: "",
          });
        }
      } catch (error) {
        console.error("Error loading user data:", error);
        // Fallback to initialUser or currentUser if available
        const user = initialUser || currentUser;
        if (user) {
          setData({
            username: user?.username || "",
            email: user?.email || "",
            gender:
              user?.profile?.gender?.toLowerCase() === "male"
                ? "male"
                : user?.profile?.gender?.toLowerCase() === "female"
                  ? "female"
                  : "male",
            location: user?.profile?.location || "",
            class_name: user?.profile?.class_name || "",
            bio: user?.profile?.bio || "",
            full_name: user?.profile?.profile_name || "",
            date_of_birth:
              user?.profile?.birthday_raw || user?.profile?.birthday
                ? (() => {
                  const birthDate =
                    user.profile.birthday_raw || user.profile.birthday;
                  const parsed = dayjs(birthDate);
                  return parsed.isValid() ? parsed : null;
                })()
                : null,
            language: "vi",
            notification_level: "all",
            email_contact: true,
            email_marketing: true,
            email_social: true,
            email_security: true,
            hide_email: user?.hide_email ?? false,
            password: "",
            confirm_text: "",
          });
        }
      }
    };

    loadUserData();
  }, []); // Only run once on mount

  // Load notification settings from API
  useEffect(() => {
    const loadNotificationSettings = async () => {
      try {
        const response = await getNotificationSettings();
        const settings = response?.data || response;

        if (settings) {
          setData((prev) => ({
            ...prev,
            notification_level: settings.notification_level || "all",
            email_contact: settings.email_contact ?? true,
            email_marketing: settings.email_marketing ?? true,
            email_social: settings.email_social ?? true,
            email_security: true, // Always true, cannot be changed
            chat_read_receipts: settings.chat_read_receipts !== false,
          }));
        }
      } catch (error) {
        console.error("Error loading notification settings:", error);
        // Keep default values if API call fails
      }
    };

    // Only load if user is logged in
    if (currentUser || loggedIn) {
      loadNotificationSettings();
    }
  }, [currentUser, loggedIn]);

  const updateData = (key, value) => {
    setData((prev) => ({ ...prev, [key]: value }));
    // Clear error for this field
    if (errors[key]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[key];
        return newErrors;
      });
    }
  };

  const handleResendVerificationEmail = async () => {
    try {
      setResendingEmail(true);
      await resendVerificationEmail();
      message.success(
        "Email xác minh đã được gửi lại. Vui lòng kiểm tra hộp thư của bạn."
      );
    } catch (error) {
      console.error("Error resending verification email:", error);
      message.error(
        error.response?.data?.message ||
        "Có lỗi xảy ra khi gửi lại email xác minh"
      );
    } finally {
      setResendingEmail(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith("image/")) {
      message.error("Vui lòng chọn file ảnh hợp lệ");
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      message.error("Kích thước file không được vượt quá 10MB");
      return;
    }

    try {
      setUploadingAvatar(true);
      const formData = new FormData();
      formData.append("avatar", file);

      const response = await updateAvatar(currentUser.username, formData);
      const responseData = response?.data || response;

      message.success(responseData?.message || "Cập nhật avatar thành công!");

      // Refresh user data to get new avatar
      try {
        const userResponse = await getCurrentUser();
        const updatedUserData = userResponse?.data || userResponse;

        if (updatedUserData) {
          setCurrentUser(updatedUserData);
        }
      } catch (error) {
        console.error("Error fetching updated user data:", error);
      }

      // Force reload to update avatar in all places
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } catch (error) {
      console.error("Error uploading avatar:", error);
      message.error(
        error.response?.data?.message || "Có lỗi xảy ra khi cập nhật avatar"
      );
    } finally {
      setUploadingAvatar(false);
      // Reset file input
      e.target.value = "";
    }
  };

  const handleCoverUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith("image/")) {
      message.error("Vui lòng chọn file ảnh hợp lệ");
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      message.error("Kích thước file không được vượt quá 10MB");
      return;
    }

    try {
      setUploadingCover(true);
      const formData = new FormData();
      formData.append("cover_photo", file);

      const response = await updateCover(currentUser.username, formData);
      const responseData = response?.data || response;

      message.success(responseData?.message || "Cập nhật ảnh bìa thành công!");

      // Refresh user data to get new cover photo url
      try {
        const userResponse = await getCurrentUser();
        const updatedUserData = userResponse?.data || userResponse;

        if (updatedUserData) {
          setCurrentUser(updatedUserData);
        }
      } catch (error) {
        console.error("Error fetching updated user data:", error);
      }

      // Force reload to update cover photo in all places
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } catch (error) {
      console.error("Error uploading cover photo:", error);
      message.error(
        error.response?.data?.message || "Có lỗi xảy ra khi cập nhật ảnh bìa"
      );
    } finally {
      setUploadingCover(false);
      // Reset file input
      e.target.value = "";
    }
  };

  const handleSubmitProfile = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrors({});

    try {
      // Check if userData is available
      if (!userData && !currentUser) {
        message.error(
          "Không tìm thấy thông tin người dùng. Vui lòng đăng nhập lại."
        );
        setLoading(false);
        return;
      }

      // Build JSON payload with only changed fields
      const payload = {};

      if (data.username && data.username !== userData?.username) {
        payload.username = data.username;
      }
      if (data.email && data.email !== userData?.email) {
        payload.email = data.email;
      }
      if (data.full_name && data.full_name !== userData?.profile_name) {
        payload.profile_name = data.full_name;
      }
      // Always send gender if it's selected
      if (data.gender && (data.gender === "male" || data.gender === "female")) {
        const genderValue = data.gender === "male" ? "Male" : "Female";
        // Compare with current profile gender (convert to proper format if exists)
        const currentGender = userData?.profile?.gender
          ? String(userData.profile.gender).toLowerCase() === "male"
            ? "Male"
            : String(userData.profile.gender).toLowerCase() === "female"
              ? "Female"
              : null
          : null;

        // Send if different from current value (or if current value is null)
        if (genderValue !== currentGender) {
          payload.gender = genderValue;
        }
      }
      if (data.location && data.location !== userData?.profile?.location) {
        payload.location = data.location;
      }
      // Only a complete class ("11 Toán") is sent; clearing sends null.
      {
        const { grade, major } = parseClassName(data.class_name);
        const cls = grade && major ? `${grade} ${major}` : null;
        if (cls !== (userData?.profile?.class_name || null)) {
          payload.class_name = cls;
        }
      }
      if (data.bio !== undefined && data.bio !== userData?.profile?.bio) {
        payload.bio = data.bio;
      }

      // Check if there's anything to update
      if (Object.keys(payload).length === 0) {
        message.info("Không có thay đổi nào để cập nhật.");
        setLoading(false);
        return;
      }

      console.log("Updating profile with payload:", payload);
      console.log(
        "Gender check - data.gender:",
        data.gender,
        "userData.profile.gender:",
        userData?.profile?.gender
      );

      // Send as JSON payload
      const response = await axiosInstance.put(
        `/v1.0/users/${currentUser.username}/profile`,
        payload,
        {
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      // Extract response data (axios wraps it in .data)
      const responseData = response?.data || response;

      // Update token if backend returns a new token
      if (responseData?.token || responseData?.access_token) {
        const newToken = responseData.token || responseData.access_token;
        if (newToken && setUserToken) {
          setUserToken(newToken);
          // Also update localStorage directly to ensure it's saved
          localStorage.setItem("TOKEN", newToken);
        }
      } else if (userToken) {
        // Ensure current token is still in localStorage (in case it was cleared)
        localStorage.setItem("TOKEN", userToken);
      }

      // Optimistic update: Update form state and currentUser immediately with values from payload
      // This ensures UI updates instantly without waiting for server refresh
      const optimisticUpdates = {};
      if (payload.username) optimisticUpdates.username = payload.username;
      if (payload.email) optimisticUpdates.email = payload.email;
      if (payload.profile_name)
        optimisticUpdates.full_name = payload.profile_name;
      if (payload.gender) {
        optimisticUpdates.gender =
          payload.gender.toLowerCase() === "male" ? "male" : "female";
      }
      if (payload.location !== undefined)
        optimisticUpdates.location = payload.location;
      if (payload.bio !== undefined) optimisticUpdates.bio = payload.bio;
      if (payload.class_name !== undefined)
        optimisticUpdates.class_name = payload.class_name || "";

      // Update form data immediately
      if (Object.keys(optimisticUpdates).length > 0) {
        setData((prev) => ({
          ...prev,
          ...optimisticUpdates,
        }));
      }

      // Update currentUser immediately with optimistic values
      if (Object.keys(optimisticUpdates).length > 0) {
        setCurrentUser((prev) => {
          if (!prev) return prev;
          const updated = {
            ...prev,
            ...(optimisticUpdates.username && {
              username: optimisticUpdates.username,
            }),
            ...(optimisticUpdates.email && { email: optimisticUpdates.email }),
            profile: {
              ...prev.profile,
              ...(optimisticUpdates.full_name && {
                profile_name: optimisticUpdates.full_name,
              }),
              ...(optimisticUpdates.gender && {
                gender: optimisticUpdates.gender === "male" ? "Male" : "Female",
              }),
              ...(optimisticUpdates.location !== undefined && {
                location: optimisticUpdates.location,
              }),
              ...(optimisticUpdates.bio !== undefined && {
                bio: optimisticUpdates.bio,
              }),
            },
          };
          return updated;
        });
      }

      // Show success message with email verification notice if email was changed
      if (responseData?.email_verification_sent) {
        message.success(
          responseData.message ||
          "Cập nhật hồ sơ thành công! Email xác minh đã được gửi đến địa chỉ email mới."
        );
      } else {
        message.success(responseData?.message || "Cập nhật hồ sơ thành công!");
      }

      // Get new username from response if it changed
      const newUsername = responseData?.user?.username;

      // Refresh user data first
      let updatedUserData = null;
      try {
        const userResponse = await getCurrentUser();
        updatedUserData = userResponse?.data || userResponse;
      } catch (error) {
        console.error("Error fetching updated user data:", error);
      }

      // Use new username if available, otherwise use current username
      const usernameToUse =
        newUsername || updatedUserData?.username || currentUser.username;

      // Fetch profile data with the correct username
      let updatedProfileData = null;
      try {
        const profileResponse = await getUserProfile(usernameToUse);
        updatedProfileData = profileResponse?.data || profileResponse;
      } catch (error) {
        console.error("Error fetching updated profile data:", error);
      }

      // Merge user and profile data - ensure we always have a user object
      let mergedUser = null;

      if (updatedUserData) {
        mergedUser = {
          ...updatedUserData,
          // Include username and email from response if available (these are the most up-to-date)
          username:
            newUsername || updatedUserData.username || currentUser.username,
          email: updatedUserData.email || currentUser.email,
          // Merge profile data
          profile:
            updatedProfileData?.profile ||
            updatedUserData.profile ||
            currentUser.profile,
        };

        // Ensure all required fields are present
        if (!mergedUser.id)
          mergedUser.id = updatedUserData.id || currentUser.id;
        if (!mergedUser.email) mergedUser.email = currentUser.email;
      } else if (updatedProfileData) {
        // Fallback: use profile data if user data fetch failed
        mergedUser = {
          ...currentUser,
          username:
            newUsername || updatedProfileData.username || currentUser.username,
          profile: updatedProfileData.profile || currentUser.profile,
        };
      } else if (responseData?.user) {
        // Last resort: use data from response
        mergedUser = {
          ...currentUser,
          ...responseData.user,
          username: responseData.user.username || currentUser.username,
          email: responseData.user.email || currentUser.email,
        };
      }

      // Always update currentUser if we have any data (this will sync with server after optimistic update)
      if (mergedUser && Object.keys(mergedUser).length > 0) {
        setCurrentUser(mergedUser);

        // Update form data with server values (merge with optimistic updates if server data is missing)
        setData((prev) => ({
          ...prev,
          username: mergedUser.username || prev.username,
          email: mergedUser.email || prev.email,
          full_name: mergedUser.profile?.profile_name ?? prev.full_name,
          gender: mergedUser.profile?.gender
            ? mergedUser.profile.gender.toLowerCase() === "male"
              ? "male"
              : mergedUser.profile.gender.toLowerCase() === "female"
                ? "female"
                : prev.gender
            : prev.gender, // Keep optimistic value if server doesn't return gender
          location: mergedUser.profile?.location ?? prev.location,
          class_name: mergedUser.profile?.class_name ?? prev.class_name,
          bio: mergedUser.profile?.bio ?? prev.bio,
          date_of_birth:
            mergedUser.profile?.birthday_raw || mergedUser.profile?.birthday
              ? (() => {
                const birthDate =
                  mergedUser.profile.birthday_raw ||
                  mergedUser.profile.birthday;
                const parsed = dayjs(birthDate);
                return parsed.isValid() ? parsed : prev.date_of_birth;
              })()
              : prev.date_of_birth,
        }));
      }

      // If username changed, reload the page to sync with new username
      if (newUsername && newUsername !== currentUser.username) {
        // Reload the page to ensure everything is in sync
        window.location.reload();
        return;
      }
    } catch (error) {
      console.error("Update profile error:", error);
      if (error.response?.data?.errors) {
        setErrors(error.response.data.errors);
      } else {
        message.error(
          error.response?.data?.message || "Có lỗi xảy ra khi cập nhật hồ sơ"
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitAccount = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrors({});

    try {
      const payload = {
        profile_name: data.full_name || undefined,
        birthday: data.date_of_birth
          ? data.date_of_birth.format("YYYY-MM-DD")
          : undefined,
      };

      await updateProfile(currentUser.username, payload);
      message.success("Cập nhật tài khoản thành công!");

      // Refresh user data
      const response = await getCurrentUser();
      if (response?.data) {
        setCurrentUser(response.data);
      }
    } catch (error) {
      console.error("Update account error:", error);
      if (error.response?.data?.errors) {
        setErrors(error.response.data.errors);
      } else {
        message.error(
          error.response?.data?.message ||
          "Có lỗi xảy ra khi cập nhật tài khoản"
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitNotifications = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrors({});

    try {
      const payload = {
        notification_level: data.notification_level,
        email_contact: data.email_contact,
        email_marketing: data.email_marketing,
        email_social: data.email_social,
        chat_read_receipts: data.chat_read_receipts,
        // email_security is always true and not sent to API
      };

      const response = await updateNotificationSettings(payload);
      const responseData = response?.data || response;

      message.success(
        responseData?.message || "Cập nhật thông báo thành công!"
      );

      // Update form data with response data
      if (responseData) {
        setData((prev) => ({
          ...prev,
          notification_level:
            responseData.notification_level || prev.notification_level,
          email_contact: responseData.email_contact ?? prev.email_contact,
          email_marketing: responseData.email_marketing ?? prev.email_marketing,
          email_social: responseData.email_social ?? prev.email_social,
          email_security: true, // Always true, cannot be changed
          chat_read_receipts: responseData.chat_read_receipts !== false,
        }));
      }
    } catch (error) {
      console.error("Update notifications error:", error);
      if (error.response?.data?.errors) {
        setErrors(error.response.data.errors);
      } else {
        message.error(
          error.response?.data?.message ||
          "Có lỗi xảy ra khi cập nhật thông báo"
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitDelete = async (e) => {
    e.preventDefault();

    if (data.confirm_text !== "XÓA TÀI KHOẢN") {
      message.error("Vui lòng nhập đúng 'XÓA TÀI KHOẢN' để xác nhận");
      return;
    }

    setLoading(true);
    setErrors({});

    try {
      // Call delete account API
      await deleteAccount({
        password: data.password,
        confirm_text: data.confirm_text,
      });

      message.success("Tài khoản đã được xóa thành công");

      // Clear auth-related info
      setCurrentUser(null);
      localStorage.removeItem("TOKEN");
      localStorage.removeItem("CURRENT_USER");

      // Also clear cookies
      if (typeof document !== "undefined") {
        document.cookie = "auth_token=; Max-Age=0; path=/; SameSite=Lax;";
        document.cookie = "refresh_token=; Max-Age=0; path=/; SameSite=Lax;";
        // Reload page and then navigate to login
        window.location.href = "/login";
      }
    } catch (error) {
      console.error("Delete account error:", error);
      if (error.response?.data?.errors) {
        setErrors(error.response.data.errors);
      } else {
        message.error(
          error.response?.data?.message ||
          "Có lỗi xảy ra khi xóa tài khoản. Vui lòng kiểm tra mật khẩu."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case "profile":
        console.log("Rendering profile tab");
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                Trang cá nhân
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
                Đây là cách người khác sẽ nhìn thấy bạn trên trang web.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                handleSubmitProfile(e);
              }}
              className="space-y-6 md:space-y-0 flex flex-col-reverse md:flex-row gap-4"
            >
              {/* Username */}
              <div className="flex flex-col gap-y-4 flex-1">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Tên đăng nhập
                  </label>
                  <Input
                    type="text"
                    value={data.username}
                    onChange={(e) => updateData("username", e.target.value)}
                    disabled={
                      typeof canChangeUsername === "object" &&
                      !canChangeUsername.canChange
                    }
                    className={`w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent ${typeof canChangeUsername === "object" &&
                        !canChangeUsername.canChange
                        ? "bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 cursor-not-allowed"
                        : "bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                      }`}
                    placeholder="Nhập tên đăng nhập"
                  />
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Đây là tên hiển thị công khai của bạn. Nó có thể là tên thật
                    hoặc biệt danh của bạn. Bạn chỉ có thể thay đổi tên đăng
                    nhập mỗi 30 ngày một lần.
                  </p>
                  {typeof canChangeUsername === "object" &&
                    !canChangeUsername.canChange && (
                      <p className="mt-1 text-xs text-amber-600 dark:text-amber-400 font-medium">
                        Bạn đã đổi tên đăng nhập{" "}
                        {canChangeUsername.daysSinceLastChange} ngày trước. Vui
                        lòng thử lại sau {canChangeUsername.daysRemaining} ngày
                        nữa.
                      </p>
                    )}
                  {errors.username && (
                    <p className="mt-1 text-xs text-red-500">
                      {Array.isArray(errors.username)
                        ? errors.username[0]
                        : errors.username}
                    </p>
                  )}
                </div>

                {/* Email */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Email đăng ký
                  </label>
                  <Input
                    type="email"
                    value={data.email}
                    onChange={(e) => updateData("email", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    placeholder="Email đăng ký"
                  />
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Email phải là duy nhất. Sau khi đổi email, bạn sẽ nhận được
                    email xác minh để xác nhận địa chỉ email mới.
                  </p>
                  {userData && !userData.email_verified_at && (
                    <div className="mt-1 space-y-2">
                      <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                        ⚠️ Email của bạn chưa được xác minh. Vui lòng kiểm tra
                        hộp thư và xác minh email để hoàn tất.
                      </p>
                      <Button
                        type="button"
                        size="small"
                        onClick={handleResendVerificationEmail}
                        loading={resendingEmail}
                        className="text-xs h-7 px-3 bg-amber-500 hover:bg-amber-600 text-white border-0 rounded-md"
                      >
                        Gửi lại thư xác minh
                      </Button>
                    </div>
                  )}
                  {errors.email && (
                    <p className="mt-1 text-xs text-red-500">
                      {Array.isArray(errors.email)
                        ? errors.email[0]
                        : errors.email}
                    </p>
                  )}
                </div>

                {/* Gender */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Giới tính
                  </label>
                  <Radio.Group
                    value={data.gender}
                    options={[
                      { value: "male", label: "Nam" },
                      { value: "female", label: "Nữ" },
                    ]}
                    onChange={(e) => updateData("gender", e.target.value)}
                    className="text-gray-700 dark:text-gray-300"
                  />
                </div>

                {/* Class */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Lớp
                  </label>
                  {(() => {
                    const { grade, major } = parseClassName(data.class_name);
                    const setClass = (g, m) =>
                      updateData("class_name", [g, m].filter(Boolean).join(" "));
                    return (
                      <div className="flex gap-2">
                        <Select
                          allowClear
                          placeholder="Khối"
                          value={grade || undefined}
                          onChange={(g) => setClass(g, major)}
                          options={CLASS_GRADES.map((g) => ({ value: g, label: `Khối ${g}` }))}
                          className="w-32"
                        />
                        <Select
                          allowClear
                          placeholder="Chuyên"
                          value={major || undefined}
                          onChange={(m) => setClass(grade, m)}
                          options={CLASS_MAJORS.map((m) => ({ value: m, label: `Chuyên ${m}` }))}
                          className="flex-1"
                        />
                      </div>
                    );
                  })()}
                </div>

                {/* Location */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Quê quán
                  </label>
                  <Input
                    type="text"
                    value={data.location}
                    onChange={(e) => updateData("location", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    placeholder="Nhập quê quán"
                  />
                </div>

                {/* Bio */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Tiểu sử
                  </label>
                  <Input.TextArea
                    value={data.bio}
                    onChange={(e) => updateData("bio", e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                    placeholder="Nhập tiểu sử của bạn"
                    rows={4}
                  />
                </div>

                {/* Submit Button */}
                <div className="pt-2">
                  <Button
                    type="submit"
                    loading={loading}
                    onClick={(e) => {
                      // Ensure form submission is triggered
                      e.preventDefault();
                      handleSubmitProfile(e);
                    }}
                    className="bg-primary-500 hover:bg-green-600 text-white border-0 px-6 py-2 rounded-md font-medium"
                  >
                    Cập nhật hồ sơ
                  </Button>
                </div>
              </div>
              {/* Profile Picture & Cover Photo */}
              <div className="flex-1 flex flex-col gap-y-4">
                {/* Profile Picture */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Ảnh đại diện
                  </label>
                  <div className="flex items-center space-x-4">
                    <div className="relative">
                      <img
                        src={`${process.env.NEXT_PUBLIC_API_URL}/v1.0/users/${currentUser?.username || userData?.username
                          }/avatar?t=${Date.now()}`}
                        alt="Avatar"
                        className="border border-gray-300 dark:!border-[#737373] w-52 h-52 rounded-full object-cover"
                      />
                      <Button
                        loading={uploadingAvatar}
                        disabled={uploadingAvatar}
                        onClick={() =>
                          document.getElementById("avatar-upload")?.click()
                        }
                        className="flex items-center dark:border-[#737373] absolute left-0 bottom-0 ml-2 mb-2 h-[36px] !px-3 text-[13px] font-semibold cursor-pointer"
                      >
                        <Edit2Icon className="w-4 h-4" />
                        <span>Sửa</span>
                      </Button>
                      <input
                        type="file"
                        id="avatar-upload"
                        accept="image/*"
                        onChange={handleAvatarUpload}
                        style={{ display: "none" }}
                      />
                    </div>
                  </div>
                </div>
                {/* Cover Photo */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    Ảnh bìa
                  </label>
                  <div className="relative w-full max-w-md">
                    {(currentUser?.profile?.cover_photo_url ||
                      userData?.profile?.cover_photo_url) ? (
                      <img
                        src={(() => {
                          const url =
                            currentUser?.profile?.cover_photo_url ||
                            userData?.profile?.cover_photo_url;
                          const separator = url.includes("?") ? "&" : "?";
                          return `${url}${separator}t=${Date.now()}`;
                        })()}
                        alt="Ảnh bìa"
                        className="border border-gray-300 dark:!border-[#737373] w-full h-40 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="border border-dashed border-gray-300 dark:!border-[#737373] w-full h-40 rounded-lg flex items-center justify-center text-sm text-gray-500 dark:text-gray-400">
                        Chưa có ảnh bìa
                      </div>
                    )}
                    <Button
                      loading={uploadingCover}
                      disabled={uploadingCover}
                      onClick={() =>
                        document.getElementById("cover-upload")?.click()
                      }
                      className="flex items-center dark:border-[#737373] absolute left-0 bottom-0 ml-2 mb-2 h-[36px] !px-3 text-[13px] font-semibold cursor-pointer"
                    >
                      <Edit2Icon className="w-4 h-4" />
                      <span>Sửa</span>
                    </Button>
                    <input
                      type="file"
                      id="cover-upload"
                      accept="image/*"
                      onChange={handleCoverUpload}
                      style={{ display: "none" }}
                    />
                  </div>
                </div>
              </div>
            </form>
          </div>
        );

      case "account":
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                Tài khoản
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
                Cập nhật cài đặt tài khoản của bạn. Đặt ngôn ngữ và múi giờ ưa
                thích của bạn.
              </p>
            </div>

            <form onSubmit={handleSubmitAccount} className="space-y-6">
              {/* Full Name */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Họ và tên
                </label>
                <Input
                  type="text"
                  value={data.full_name}
                  onChange={(e) => {
                    updateData("full_name", e.target.value);
                    // The API reports a refused name under `profile_name`.
                    if (errors.profile_name) {
                      setErrors((prev) => {
                        const next = { ...prev };
                        delete next.profile_name;
                        return next;
                      });
                    }
                  }}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  placeholder="Dương Tùng Anh (Tunna Duong)"
                />
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Đây là tên sẽ được hiển thị công khai trên hồ sơ của bạn, bảng
                  tin và diễn đàn.
                </p>
                {fancyName && !fancyName.unlocked && (
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Biểu tượng cảm xúc và ký tự đặc biệt trong tên sẽ mở khóa
                    khi bạn đạt {fancyName.required_points ?? 2000} điểm.
                  </p>
                )}
                {(errors.full_name || errors.profile_name) && (
                  <p className="mt-1 text-xs text-red-500">
                    {[errors.full_name, errors.profile_name]
                      .flat()
                      .filter(Boolean)[0]}
                  </p>
                )}
              </div>

              {/* Date of Birth */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Ngày tháng năm sinh
                </label>
                <div className="relative">
                  <DatePicker
                    value={data.date_of_birth}
                    onChange={(date) => updateData("date_of_birth", date)}
                    placeholder="Chọn ngày sinh"
                    format="DD/MM/YYYY"
                    className="w-full"
                    disabledDate={(current) =>
                      current &&
                      (current.isBefore(dayjs("1900-01-01"), "day") ||
                        !current.isBefore(dayjs(), "day"))
                    }
                  />
                </div>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Ngày sinh của bạn được sử dụng để tính toán tuổi của bạn.
                </p>
                {errors.date_of_birth && (
                  <p className="mt-1 text-xs text-red-500">
                    {errors.date_of_birth}
                  </p>
                )}
              </div>

              {/* Language */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Ngôn ngữ
                </label>

                <Select
                  value={data.language}
                  onChange={(value) => updateData("language", value)}
                  style={{ width: "100%" }}
                  options={[{ label: "Tiếng Việt", value: "vi" }]}
                  placeholder="Chọn ngôn ngữ"
                  className="shadow-sm"
                />
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Đây là ngôn ngữ sẽ được sử dụng trên website
                </p>
                {errors.language && (
                  <p className="mt-1 text-xs text-red-500">{errors.language}</p>
                )}
              </div>

              {/* Theme */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Giao diện
                </label>

                <Radio.Group
                  value={theme}
                  onChange={(e) => {
                    const newTheme = e.target.value;
                    changeTheme(newTheme);
                  }}
                  className="w-full"
                >
                  <div className="flex flex-col gap-3">
                    <Radio
                      value="light"
                      className="text-gray-700 dark:text-gray-300"
                    >
                      Sáng
                    </Radio>
                    <Radio
                      value="dark"
                      className="text-gray-700 dark:text-gray-300"
                    >
                      Tối
                    </Radio>
                    <Radio
                      value="auto"
                      className="text-gray-700 dark:text-gray-300"
                    >
                      Theo hệ thống
                    </Radio>
                  </div>
                </Radio.Group>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Chọn giao diện bạn muốn sử dụng trên website
                </p>
                {errors.theme && (
                  <p className="mt-1 text-xs text-red-500">{errors.theme}</p>
                )}
              </div>

              {/* Submit Button */}
              <div>
                <Button
                  type="submit"
                  loading={loading}
                  onClick={(e) => {
                    // Ensure form submission is triggered
                    e.preventDefault();
                    handleSubmitAccount(e);
                  }}
                  className="text-white border-0 px-6 py-2 rounded-md font-medium"
                >
                  Cập nhật tài khoản
                </Button>
              </div>
            </form>

            {/* Chat Privacy */}
            <div className="mt-8 pt-8 border-t border-gray-200 dark:border-gray-700">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-4">
                Quyền riêng tư
              </h3>
              <div className="flex items-center justify-between py-2">
                <div>
                  <h4 className="text-sm font-medium text-gray-800 dark:text-gray-200">
                    Trạng thái đã xem
                  </h4>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Khi tắt, người khác không biết bạn đã xem tin và bạn cũng không thể xem ai đã xem tin của bạn.
                  </p>
                </div>
                <Switch
                  checked={data.chat_read_receipts}
                  onChange={async (checked) => {
                    updateData("chat_read_receipts", checked);
                    try {
                      await updateNotificationSettings({ chat_read_receipts: checked });
                    } catch {
                      updateData("chat_read_receipts", !checked);
                    }
                  }}
                  className="ml-4"
                />
              </div>
              <div className="flex items-center justify-between py-2">
                <div>
                  <h4 className="text-sm font-medium text-gray-800 dark:text-gray-200">
                    Ẩn email trên trang cá nhân
                  </h4>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Người khác sẽ không thấy email của bạn khi xem trang cá nhân.
                  </p>
                </div>
                <Switch
                  checked={data.hide_email}
                  onChange={async (checked) => {
                    updateData("hide_email", checked);
                    try {
                      await updateProfile(currentUser.username, { hide_email: checked });
                    } catch {
                      updateData("hide_email", !checked);
                    }
                  }}
                  className="ml-4"
                />
              </div>
            </div>

            {/* Yoyo AI Translation */}
            <div className="mt-8 pt-8 border-t border-gray-200 dark:border-gray-700">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-500" />
                Dịch thuật Yoyo AI
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                Chọn ngôn ngữ đích khi dịch bài viết diễn đàn bằng Yoyo AI.
              </p>
              <div className="flex items-center justify-between py-2">
                <div>
                  <h4 className="text-sm font-medium text-gray-800 dark:text-gray-200">
                    Ngôn ngữ dịch bài viết
                  </h4>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Bài viết sẽ được Yoyo AI dịch sang ngôn ngữ này khi chọn &quot;Dịch bằng Yoyo AI&quot;.
                  </p>
                </div>
                <Select
                  value={aiTranslateLang}
                  onChange={(val) => {
                    setAiTranslateLang(val);
                    setAiTranslatePreference(val);
                    message.success("Đã cập nhật ngôn ngữ dịch Yoyo AI");
                  }}
                  className="w-56"
                  options={AI_TRANSLATION_LANGUAGES.map((l) => ({
                    value: l.code,
                    label: `${l.flag} ${l.label}`,
                  }))}
                />
              </div>
            </div>

            {/* Two-factor authentication */}
            <div className="mt-8 pt-8 border-t border-gray-200 dark:border-gray-700">
              <TwoFactorSettings />
            </div>

            {/* Passkeys (password-less login) */}
            <div className="mt-8 pt-8 border-t border-gray-200 dark:border-gray-700">
              <PasskeySettings />
            </div>

            {/* Logged-in devices */}
            <div className="mt-8 pt-8 border-t border-gray-200 dark:border-gray-700">
              <DeviceSessions />
            </div>

            {/* Delete Account Section */}
            <div className="mt-8 pt-8 border-t border-gray-200 dark:border-gray-700">
              <div className="space-y-6">
                <div>
                  <h3 className="text-lg font-semibold text-red-600 dark:text-red-400 mb-2">
                    Xóa tài khoản
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
                    Xóa vĩnh viễn tài khoản và tất cả dữ liệu của bạn. Hành động
                    này không thể hoàn tác.
                  </p>
                </div>

                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 mb-6">
                  <div className="flex">
                    <div className="flex-shrink-0">
                      <Trash2 className="h-5 w-5 text-red-400" />
                    </div>
                    <div className="ml-3">
                      <h3 className="text-sm font-medium text-red-800 dark:text-red-200">
                        Cảnh báo quan trọng
                      </h3>
                      <div className="mt-2 text-sm text-red-700 dark:text-red-300">
                        <ul className="list-disc list-inside space-y-1">
                          <li>
                            Tất cả bài viết, bình luận và tương tác của bạn sẽ
                            bị xóa vĩnh viễn
                          </li>
                          <li>Bạn sẽ mất quyền truy cập vào tài khoản này</li>
                          <li>Không thể khôi phục dữ liệu sau khi xóa</li>
                          <li>
                            Email của bạn có thể được sử dụng để tạo tài khoản
                            mới
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>

                <form onSubmit={handleSubmitDelete} className="space-y-6">
                  {/* Password Confirmation */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Mật khẩu hiện tại
                    </label>
                    <input
                      type="password"
                      value={data.password}
                      onChange={(e) => updateData("password", e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-md focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent"
                      placeholder="Nhập mật khẩu hiện tại"
                      required
                    />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Chúng tôi cần xác nhận mật khẩu để xóa tài khoản
                    </p>
                    {errors.password && (
                      <p className="mt-1 text-xs text-red-500">
                        {errors.password}
                      </p>
                    )}
                  </div>

                  {/* Confirmation Text */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Xác nhận xóa tài khoản
                    </label>
                    <input
                      type="text"
                      value={data.confirm_text}
                      onChange={(e) =>
                        updateData("confirm_text", e.target.value)
                      }
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-md focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent"
                      placeholder="Gõ 'XÓA TÀI KHOẢN' để xác nhận"
                      required
                    />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      Gõ chính xác &quot;XÓA TÀI KHOẢN&quot; (viết hoa) để xác
                      nhận
                    </p>
                    {errors.confirm_text && (
                      <p className="mt-1 text-xs text-red-500">
                        {errors.confirm_text}
                      </p>
                    )}
                  </div>

                  {/* Submit Button */}
                  <div>
                    <Button
                      type="submit"
                      loading={loading}
                      disabled={
                        data.confirm_text !== "XÓA TÀI KHOẢN" || loading
                      }
                      className="bg-red-600 hover:bg-red-700 text-white border-0 px-6 py-2 rounded-md font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                      htmlType="submit"
                    >
                      Xóa vĩnh viễn tài khoản
                    </Button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        );

      case "notifications":
        return (
          <div className="space-y-8">
            <form onSubmit={handleSubmitNotifications} className="space-y-8">
              {/* General Notifications */}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                  Thông báo
                </h3>
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
                  Cấu hình cách bạn nhận thông báo.
                </p>

                <Radio.Group
                  value={data.notification_level}
                  onChange={(e) =>
                    updateData("notification_level", e.target.value)
                  }
                  className="space-y-3"
                >
                  <div className="flex flex-col space-y-3">
                    <Radio
                      value="all"
                      className="text-gray-700 dark:text-gray-300"
                    >
                      Tất cả thông báo
                    </Radio>
                    <Radio
                      value="mentions"
                      className="text-gray-700 dark:text-gray-300"
                    >
                      Tin nhắn trực tiếp và đề cập
                    </Radio>
                    <Radio
                      value="none"
                      className="text-gray-700 dark:text-gray-300"
                    >
                      Không có thông báo
                    </Radio>
                  </div>
                </Radio.Group>
              </div>

              {/* Email Notifications */}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                  Thông báo qua email
                </h3>

                <div className="space-y-6">
                  {/* Contact Email */}
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h4 className="font-medium text-gray-900 dark:text-white">
                        Email liên lạc
                      </h4>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Nhận email về hoạt động tài khoản của bạn.
                      </p>
                    </div>
                    <Switch
                      checked={data.email_contact}
                      onChange={(checked) =>
                        updateData("email_contact", checked)
                      }
                      className="ml-4"
                    />
                  </div>

                  {/* Marketing Email */}
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h4 className="font-medium text-gray-900 dark:text-white">
                        Email marketing
                      </h4>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Nhận email về sản phẩm mới, tính năng, và nhiều hơn nữa.
                      </p>
                    </div>
                    <Switch
                      checked={data.email_marketing}
                      onChange={(checked) =>
                        updateData("email_marketing", checked)
                      }
                      className="ml-4"
                    />
                  </div>

                  {/* Social Email */}
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h4 className="font-medium text-gray-900 dark:text-white">
                        Email xã hội
                      </h4>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Nhận email về yêu cầu kết bạn, theo dõi, và nhiều hơn
                        nữa.
                      </p>
                    </div>
                    <Switch
                      checked={data.email_social}
                      onChange={(checked) =>
                        updateData("email_social", checked)
                      }
                      className="ml-4"
                    />
                  </div>

                  {/* Security Email */}
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <h4 className="font-medium text-gray-900 dark:text-white">
                        Email bảo mật
                      </h4>
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Nhận email về hoạt động và bảo mật tài khoản của bạn.
                        <span className="block mt-1 text-xs text-gray-500 dark:text-gray-500">
                          (Luôn bật để đảm bảo an toàn tài khoản)
                        </span>
                      </p>
                    </div>
                    <Switch checked={true} disabled={true} className="ml-4" />
                  </div>
                </div>
              </div>

              {/* Submit Button */}
              <div>
                <Button
                  type="submit"
                  loading={loading}
                  onClick={(e) => {
                    // Ensure form submission is triggered
                    e.preventDefault();
                    handleSubmitNotifications(e);
                  }}
                  className="text-white border-0 px-6 py-2 rounded-md font-medium"
                >
                  Cập nhật thông báo
                </Button>
              </div>
            </form>
          </div>
        );

      case "blocked":
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                Người dùng đã chặn
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
                Những người bạn đã chặn sẽ không thể nhắn tin, bình luận, thả react, vote hay gửi thông báo cho bạn nữa. Bỏ chặn để khôi phục lại bình thường.
              </p>
            </div>

            {blockedUsersLoading ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">Đang tải...</p>
            ) : blockedUsers.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">Bạn chưa chặn ai cả.</p>
            ) : (
              <div className="space-y-2">
                {blockedUsers.map((user) => (
                  <div
                    key={user.id}
                    className="flex items-center justify-between p-3 rounded-md border border-gray-200 dark:border-neutral-700"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={`${process.env.NEXT_PUBLIC_API_URL}/v1.0/users/${user.username}/avatar`}
                        alt=""
                        className="w-10 h-10 rounded-full bg-gray-200 dark:bg-neutral-700"
                      />
                      <div>
                        <p className="text-sm font-medium text-gray-900 dark:text-white">
                          {user.profile?.profile_name || user.username}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          @{user.username}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="small"
                      loading={unblockingId === user.id}
                      onClick={() => handleUnblock(user.id)}
                      className="!border-[#319527] !text-[#319527] hover:!bg-[#319527] hover:!text-white"
                    >
                      Bỏ chặn
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case "student-kyc":
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                Xác minh học sinh CBH
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mb-6">
                Xác minh tài khoản học sinh để nhận <span className="font-semibold text-green-600">giảm giá 10%</span> tại Gift Shop. Admin sẽ xét duyệt trong vòng 24 giờ.
              </p>
            </div>

            {kycLoading ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">Đang tải...</p>
            ) : kycStatus?.is_verified ? (
              <div className="flex items-start gap-4 p-4 bg-green-50 dark:bg-green-900/20 rounded-xl border border-green-200 dark:border-green-800">
                <CheckCircle2 size={24} className="text-green-500 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-semibold text-green-800 dark:text-green-300">Tài khoản đã được xác minh học sinh</p>
                  <p className="text-sm text-green-700 dark:text-green-400 mt-1">
                    Bạn đang được hưởng giảm giá <strong>10%</strong> tại Gift Shop.
                    Xác minh từ: {new Date(kycStatus.verified_at).toLocaleDateString("vi-VN")}
                  </p>
                </div>
              </div>
            ) : kycStatus?.verification?.status === "pending" ? (
              <div className="flex items-start gap-4 p-4 bg-yellow-50 dark:bg-yellow-900/20 rounded-xl border border-yellow-200 dark:border-yellow-800">
                <Clock size={24} className="text-yellow-500 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-semibold text-yellow-800 dark:text-yellow-300">Đang chờ xét duyệt</p>
                  <p className="text-sm text-yellow-700 dark:text-yellow-400 mt-1">
                    Yêu cầu của bạn đã được gửi và đang được xem xét. Vui lòng đợi admin duyệt trong 24 giờ.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {kycStatus?.verification?.status === "rejected" && (
                  <div className="flex items-start gap-4 p-4 bg-red-50 dark:bg-red-900/20 rounded-xl border border-red-200 dark:border-red-800">
                    <XCircle size={24} className="text-red-500 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="font-semibold text-red-800 dark:text-red-300">Yêu cầu đã bị từ chối</p>
                      {kycStatus.verification.rejection_reason && (
                        <p className="text-sm text-red-700 dark:text-red-400 mt-1">
                          Lý do: {kycStatus.verification.rejection_reason}
                        </p>
                      )}
                      <p className="text-sm text-red-600 dark:text-red-400 mt-1">Bạn có thể gửi lại yêu cầu bên dưới.</p>
                    </div>
                  </div>
                )}

                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Ảnh selfie cầm thẻ học sinh <span className="text-red-500">*</span>
                    </label>
                    <div
                      className="border-2 border-dashed border-gray-300 dark:border-neutral-600 rounded-xl p-4 text-center cursor-pointer hover:border-green-400 transition-colors"
                      onClick={() => document.getElementById("selfie-input").click()}
                    >
                      {selfiePreview ? (
                        <img src={selfiePreview} alt="Selfie preview" className="mx-auto max-h-40 rounded-lg object-cover" />
                      ) : (
                        <div className="py-4">
                          <GraduationCap size={32} className="mx-auto text-gray-400 mb-2" />
                          <p className="text-sm text-gray-500 dark:text-gray-400">Click để chọn ảnh selfie</p>
                          <p className="text-xs text-gray-400 mt-1">Chụp rõ mặt và thẻ học sinh</p>
                        </div>
                      )}
                    </div>
                    <input id="selfie-input" type="file" accept="image/*" className="hidden" onChange={(e) => handleKycFileChange(e, "selfie")} />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Ảnh thẻ học sinh (mặt trước) <span className="text-red-500">*</span>
                    </label>
                    <div
                      className="border-2 border-dashed border-gray-300 dark:border-neutral-600 rounded-xl p-4 text-center cursor-pointer hover:border-green-400 transition-colors"
                      onClick={() => document.getElementById("card-input").click()}
                    >
                      {cardPreview ? (
                        <img src={cardPreview} alt="Card preview" className="mx-auto max-h-40 rounded-lg object-cover" />
                      ) : (
                        <div className="py-4">
                          <Shield size={32} className="mx-auto text-gray-400 mb-2" />
                          <p className="text-sm text-gray-500 dark:text-gray-400">Click để chọn ảnh thẻ</p>
                          <p className="text-xs text-gray-400 mt-1">Chụp rõ thông tin trên thẻ</p>
                        </div>
                      )}
                    </div>
                    <input id="card-input" type="file" accept="image/*" className="hidden" onChange={(e) => handleKycFileChange(e, "card")} />
                  </div>
                </div>

                <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4 text-sm text-blue-800 dark:text-blue-300">
                  <p className="font-semibold mb-1">Lưu ý khi chụp ảnh:</p>
                  <ul className="list-disc list-inside space-y-1 text-blue-700 dark:text-blue-400">
                    <li>Ảnh selfie: Chụp rõ mặt cùng thẻ học sinh Chuyên Biên Hòa</li>
                    <li>Thẻ học sinh: Chụp rõ tên, lớp, năm học trên thẻ</li>
                    <li>Ảnh phải rõ nét, không bị mờ hay che khuất</li>
                  </ul>
                </div>

                <Button
                  type="primary"
                  size="large"
                  loading={kycSubmitting}
                  onClick={handleKycSubmit}
                  disabled={!selfieFile || !cardFile}
                >
                  Gửi yêu cầu xác minh
                </Button>
              </div>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  // Show loading or redirect message while checking auth
  if ((hasAuthError || !initialUser) && !currentUser && !loggedIn) {
    return (
      <DefaultLayout activeNav="settings">
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#319527] mx-auto mb-4"></div>
            <p className="text-gray-600 dark:text-gray-400">Đang xác thực...</p>
          </div>
        </div>
      </DefaultLayout>
    );
  }

  const user = initialUser || currentUser;

  // Still show page even if initialUser is null but currentUser exists
  // This allows the page to work after login redirect
  if (!user) {
    return (
      <DefaultLayout activeNav="settings">
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-center">
            <p className="text-gray-600 dark:text-gray-400">
              Vui lòng đăng nhập để truy cập cài đặt.
            </p>
          </div>
        </div>
      </DefaultLayout>
    );
  }

  return (
    <DefaultLayout activeNav="settings">
      <div className="min-h-screen">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
              Cài đặt
            </h1>
            <p className="mt-2 text-gray-600 dark:text-gray-400">
              Quản lý cài đặt tài khoản và thiết lập thông báo email.
            </p>
          </div>

          <div className="flex flex-col lg:flex-row gap-8">
            {/* Sidebar */}
            <div className="lg:w-64 flex-shrink-0">
              <nav className="space-y-1">
                <button
                  onClick={() => setActiveTab("profile")}
                  className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${activeTab === "profile"
                      ? "bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 border-r-2 border-green-600 dark:border-green-400"
                      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-neutral-800"
                    }`}
                >
                  <User className="w-5 h-5 mr-3" />
                  Trang cá nhân
                </button>
                <Link
                  href="/settings/appearance"
                  className="w-full flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-neutral-800"
                >
                  <Palette className="w-5 h-5 mr-3" />
                  Giao diện hồ sơ
                </Link>
                <button
                  onClick={() => setActiveTab("account")}
                  className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${activeTab === "account"
                      ? "bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 border-r-2 border-green-600 dark:border-green-400"
                      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-neutral-800"
                    }`}
                >
                  <Shield className="w-5 h-5 mr-3" />
                  Tài khoản
                </button>
                <button
                  onClick={() => setActiveTab("notifications")}
                  className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${activeTab === "notifications"
                      ? "bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 border-r-2 border-green-600 dark:border-green-400"
                      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-neutral-800"
                    }`}
                >
                  <Bell className="w-5 h-5 mr-3" />
                  Thông báo
                </button>
                <button
                  onClick={() => setActiveTab("blocked")}
                  className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${activeTab === "blocked"
                      ? "bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 border-r-2 border-green-600 dark:border-green-400"
                      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-neutral-800"
                    }`}
                >
                  <UserX className="w-5 h-5 mr-3" />
                  Đã chặn
                </button>
                <button
                  onClick={() => setActiveTab("student-kyc")}
                  className={`w-full flex items-center px-3 py-2 text-sm font-medium rounded-md transition-colors ${activeTab === "student-kyc"
                      ? "bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 border-r-2 border-green-600 dark:border-green-400"
                      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-neutral-800"
                    }`}
                >
                  <GraduationCap className="w-5 h-5 mr-3" />
                  Xác minh học sinh
                </button>
              </nav>
            </div>

            {/* Main Content */}
            <div className="flex-1">
              <div className="bg-white dark:!bg-[#3c3c3c] rounded-lg shadow-sm border border-gray-200 dark:!border-[#737373] p-6">
                {renderTabContent()}
              </div>
            </div>
          </div>
        </div>
      </div>
    </DefaultLayout>
  );
}
