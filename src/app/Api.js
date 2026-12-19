import * as Api from "../services/api/ApiByAxios";
import axiosInstance from "../services/api/AxiosCustom";
import { getWrappedYear } from "@/utils/wrappedSeason";

// Authentication
export const loginRequest = (params) => {
  return Api.postRequest("/v1.0/login", params);
};

// `params.push_endpoint`: this browser's web push subscription, so the API
// stops pushing to it for the account being logged out.
export const logoutRequest = (params) => {
  return Api.postRequest("/v1.0/logout", params);
};

export const signupRequest = (params) => {
  return Api.postRequest("/v1.0/register", params);
};

// Two-factor authentication
// Login: when /login (or /login/oauth) answers `two_factor_required`, the
// token is only issued after the code is checked here.
export const verifyTwoFactorLogin = (params) => {
  return Api.postRequest("/v1.0/login/two-factor", params);
};

export const resendTwoFactorLoginCode = (params) => {
  return Api.postRequest("/v1.0/login/two-factor/resend", params);
};

// Settings
export const getTwoFactorStatus = () => Api.getRequest("/v1.0/two-factor");
export const setupTwoFactorTotp = (params) => Api.postRequest("/v1.0/two-factor/totp", params);
export const setupTwoFactorEmail = (params) => Api.postRequest("/v1.0/two-factor/email", params);
// Two-factor by approval on a device that is already logged in.
export const setupTwoFactorDevice = (params) => Api.postRequest("/v1.0/two-factor/device", params);
// The device logging in: ask for an approval (shows a number), then poll.
export const startLoginApproval = (params) =>
  Api.postRequest("/v1.0/login/two-factor/approval", params);
export const getLoginApprovalStatus = (params) =>
  Api.postRequest("/v1.0/login/two-factor/approval/status", params);
// A logged-in device: the logins waiting for an answer, and answering one.
export const getLoginApprovals = () => Api.getRequest("/v1.0/two-factor/approvals");
export const respondLoginApproval = (id, params) =>
  Api.postRequest(`/v1.0/two-factor/approvals/${id}`, params);
export const sendTwoFactorEmailCode = () => Api.postRequest("/v1.0/two-factor/email/send");
export const confirmTwoFactor = (params) => Api.postRequest("/v1.0/two-factor/confirm", params);
export const disableTwoFactor = (params) => Api.postRequest("/v1.0/two-factor/disable", params);
export const regenerateTwoFactorRecoveryCodes = (params) =>
  Api.postRequest("/v1.0/two-factor/recovery-codes", params);
export const forgetTwoFactorTrustedDevices = () =>
  Api.deleteRequest("/v1.0/two-factor/trusted-devices");
// skip: true = logins through Google/Facebook/Apple need no second step.
export const setTwoFactorSocialLogin = (skip) =>
  Api.putRequest("/v1.0/two-factor/social-login", { skip });

// Logged-in devices
export const getDeviceSessions = () => Api.getRequest("/v1.0/sessions");
export const logoutDeviceSession = (id) => Api.deleteRequest(`/v1.0/sessions/${id}`);
// Logs out every device except this one
export const logoutOtherDeviceSessions = () => Api.deleteRequest("/v1.0/sessions");

// Passkeys: log in with the device's fingerprint/face/PIN - no password and
// no two-factor step.
export const getPasskeyLoginOptions = () => Api.postRequest("/v1.0/login/passkey/options");
export const loginWithPasskey = (params) => Api.postRequest("/v1.0/login/passkey", params);
export const getPasskeys = () => Api.getRequest("/v1.0/passkeys");
export const getPasskeyRegistrationOptions = (params) =>
  Api.postRequest("/v1.0/passkeys/options", params);
export const storePasskey = (params) => Api.postRequest("/v1.0/passkeys", params);
export const deletePasskey = (id) => Api.deleteRequest(`/v1.0/passkeys/${id}`);

export const getFeedPosts = (page = 1) => {
  return Api.getRequest("/v1.0/topics?page=" + page);
};

// `seed` re-deals the ranked feed into a different order on every visit
// ("slot machine"): pass a fresh random seed per page load, and keep the same
// seed while paginating so pages don't overlap.
export const getPersonalizedFeedPosts = (page = 1, seed = null) => {
  const seedParam = seed == null ? "" : "&seed=" + seed;
  return Api.getRequest("/v1.0/topics/feed?page=" + page + seedParam);
};

export const getLatestFeedPosts = (page = 1) => {
  return Api.getRequest("/v1.0/topics/feed?mode=latest&page=" + page);
};

export const getFollowingFeedPosts = (page = 1) => {
  return Api.getRequest("/v1.0/topics/feed?mode=following&page=" + page);
};

export const incrementPostView = (id) => {
  return Api.postRequest("/v1.0/topics/" + id + "/views");
};

export const incrementPostViewAuthenticated = (id) => {
  return Api.postRequest("/v1.0/topics/" + id + "/views/authenticated");
};

export const votePost = (id, params) => {
  return Api.postRequest("/v1.0/topics/" + id + "/votes", params);
};

export const savePost = (id) => {
  return Api.postRequest("/v1.0/user/saved-topics", { topic_id: id });
};

export const unsavePost = (id) => {
  return Api.deleteRequest("/v1.0/user/saved-topics/" + id);
};

// Per-user feed filter ("Ẩn bài viết") - hides the post from this user's feed
// only, it stays public and reachable by link.
export const hidePost = (id) => {
  return Api.postRequest("/v1.0/user/hidden-topics", { topic_id: id });
};

export const unhidePost = (id) => {
  return Api.deleteRequest("/v1.0/user/hidden-topics/" + id);
};

// Archive ("kho lưu trữ") flips the post's own `hidden` column: it disappears
// for everyone and only the author keeps seeing it, on their profile and at
// /my-archives.
export const archivePost = (id) => {
  return Api.postRequest("/v1.0/topics/" + id + "/archive");
};

export const unarchivePost = (id) => {
  return Api.deleteRequest("/v1.0/topics/" + id + "/archive");
};

export const getArchivedPosts = (params = {}) => {
  return Api.getRequest("/v1.0/user/archived-topics", params);
};

export const createPost = (params, config = {}) => {
  return Api.postRequest("/v1.0/topics", params, config);
};

export const deletePost = (id) => {
  return Api.deleteRequest("/v1.0/topics/" + id);
};

export const updatePost = (id, params, config = {}) => {
  return Api.postFormDataRequest("/v1.0/topics/" + id, params, config);
};

export const translateTopic = (id, targetLang = "vi") => {
  return Api.postRequest(`/v1.0/topics/${id}/translate`, { target_lang: targetLang });
};

export const verifyEmail = (token) => {
  return Api.getRequest("/v1.0/email/verify/" + token);
};

export const resendVerificationEmail = () => {
  return Api.postRequest("/v1.0/email/resend-verification");
};

export const getCurrentUser = () => {
  return Api.getRequest("/v1.0/user");
};

export const getUserProfile = (username) => {
  return Api.getRequest(`/v1.0/users/${username}/profile`);
};

export const forgotPassword = (params) => {
  return Api.postRequest("/v1.0/password/reset", params);
};

export const uploadFile = (formData) => {
  return Api.postFormDataRequest("/v1.0/upload", formData);
};

export const forgotPasswordVerify = (params) => {
  return Api.postRequest("/v1.0/password/reset/verify", params);
};

export const getPostDetail = (id) => {
  return Api.getRequest("/v1.0/topics/" + id);
};

export const getRelatedPosts = (id) => {
  return Api.getRequest("/v1.0/topics/" + id + "/related");
};

export const commentPost = (id, params) => {
  if (params instanceof FormData) {
    return Api.postFormDataRequest("/v1.0/topics/" + id + "/comments", params);
  }
  return Api.postRequest("/v1.0/topics/" + id + "/comments", params);
};

export const voteComment = (id, params) => {
  return Api.postRequest("/v1.0/comments/" + id + "/votes", params);
};

export const getForumCategories = () => {
  return Api.getRequest("/v1.0/forum/categories");
};

export const getForumData = () => {
  return Api.getRequest("/v1.0/forum-data");
};

export const getHomeData = (sort = "latest") => {
  return Api.getRequest(`/v1.0/home?sort=${sort}`);
};

export const getTopUsers = (limit = 8) => {
  return Api.getRequest(`/v1.0/users/ranking?limit=${limit}`);
};

export const dailyCheckin = () => Api.postRequest("/v1.0/checkin");
export const getCheckinStatus = () => Api.getRequest("/v1.0/checkin/status");
export const getMemberTiers = () => Api.getRequest("/v1.0/member-tiers");

export const getYouthNews = (page = 1) => {
  return Api.getRequest(`/v1.0/youth-news?page=${page}`);
};

// Activities
export const getActivities = () => {
  return Api.getRequest("/v1.0/activities");
};

export const getCommentedPosts = () => {
  return Api.getRequest("/v1.0/activities/commented");
};

export const getLikedPosts = () => {
  return Api.getRequest("/v1.0/activities/liked");
};

export const getCreatedPosts = () => {
  return Api.getRequest("/v1.0/activities/posts");
};

// Online Users
export const trackOnlineUser = () => {
  return Api.postRequest("/v1.0/online-users/track");
};

// Chat
export const getConversations = () => {
  return Api.getRequest("/v1.0/chat/conversations");
};

export const createPrivateConversation = (params) => {
  return Api.postRequest("/v1.0/chat/conversations", params);
};

export const getMessages = (conversationId, page = 1) => {
  return Api.getRequest(`/v1.0/chat/conversations/${conversationId}/messages`, {
    page,
  });
};

export const getConversationMedia = (conversationId, type, page = 1) => {
  return Api.getRequest(`/v1.0/chat/conversations/${conversationId}/media`, {
    type,
    page,
  });
};

export const sendMessage = (conversationId, params) => {
  return Api.postRequest(
    `/v1.0/chat/conversations/${conversationId}/messages`,
    params
  );
};

export const sendMessageWithFile = (conversationId, formData, config = {}) => {
  return Api.postFormDataRequest(
    `/v1.0/chat/conversations/${conversationId}/messages`,
    formData,
    config
  );
};

export const markAsRead = (conversationId) => {
  return Api.postRequest(`/v1.0/chat/conversations/${conversationId}/read`);
};

export const markConversationAsDelivered = (conversationId, messageId = null) => {
  return Api.postRequest(`/v1.0/chat/conversations/${conversationId}/delivered`, messageId ? { message_id: messageId } : {});
};

export const createGroupConversation = (params) => {
  return Api.postRequest("/v1.0/chat/groups", params);
};

export const getGroupDetails = (conversationId) => {
  return Api.getRequest(`/v1.0/chat/groups/${conversationId}`);
};

export const getGroupSeenReceipts = (conversationId) => {
  return Api.getRequest(`/v1.0/chat/groups/${conversationId}/seen`);
};

export const leaveGroup = (conversationId) => {
  return Api.postRequest(`/v1.0/chat/groups/${conversationId}/leave`);
};

export const updateGroupConversation = (conversationId, params) => {
  return Api.putRequest(`/v1.0/chat/groups/${conversationId}`, params);
};

export const updateGroupPermissions = (conversationId, params) => {
  return Api.putRequest(`/v1.0/chat/groups/${conversationId}/permissions`, params);
};

export const addGroupParticipants = (conversationId, params) => {
  return Api.postRequest(
    `/v1.0/chat/groups/${conversationId}/participants`,
    params
  );
};

export const removeGroupParticipant = (conversationId, userId) => {
  return Api.deleteRequest(
    `/v1.0/chat/groups/${conversationId}/participants/${userId}`
  );
};

export const deleteGroupConversation = (conversationId) => {
  return Api.deleteRequest(`/v1.0/chat/groups/${conversationId}`);
};

export const updateGroupAvatar = (conversationId, formData) => {
  return Api.postFormDataRequest(
    `/v1.0/chat/groups/${conversationId}/avatar`,
    formData
  );
};

export const addGroupDeputy = (conversationId, userId) => {
  return Api.postRequest(`/v1.0/chat/groups/${conversationId}/deputies`, {
    user_id: userId,
  });
};

export const removeGroupDeputy = (conversationId, userId) => {
  return Api.deleteRequest(
    `/v1.0/chat/groups/${conversationId}/deputies/${userId}`
  );
};

export const transferGroupOwnership = (conversationId, userId) => {
  return Api.postRequest(
    `/v1.0/chat/groups/${conversationId}/transfer-ownership`,
    { user_id: userId }
  );
};

export const getGroupInviteLink = (conversationId) => {
  return Api.getRequest(`/v1.0/chat/groups/${conversationId}/invite-link`);
};

export const regenerateGroupInviteLink = (conversationId) => {
  return Api.postRequest(
    `/v1.0/chat/groups/${conversationId}/invite-link/regenerate`
  );
};

// Chat background (private + group conversations, not the public chat)
export const getConversationBackground = (conversationId) => {
  return Api.getRequest(`/v1.0/chat/conversations/${conversationId}/background`);
};

export const uploadConversationBackground = (conversationId, formData) => {
  return Api.postFormDataRequest(
    `/v1.0/chat/conversations/${conversationId}/background`,
    formData
  );
};

export const selectConversationBackground = (conversationId, userContentId) => {
  return Api.postRequest(
    `/v1.0/chat/conversations/${conversationId}/background/select`,
    { user_content_id: userContentId }
  );
};

export const resetConversationBackground = (conversationId) => {
  return Api.deleteRequest(`/v1.0/chat/conversations/${conversationId}/background`);
};

export const getGroupInvitePreview = (token) => {
  return Api.getRequest(`/v1.0/chat/groups/invite/${token}`);
};

export const joinGroupViaInvite = (token) => {
  return Api.postRequest(`/v1.0/chat/groups/invite/${token}/join`);
};

export const deleteMessage = (messageId) => {
  return Api.deleteRequest(`/v1.0/chat/messages/${messageId}`);
};

export const editMessage = (messageId, params) => {
  return Api.putRequest(`/v1.0/chat/messages/${messageId}`, params);
};

export const reactToMessage = (messageId, reactionType) => {
  return Api.postRequest(`/v1.0/chat/messages/${messageId}/reactions`, {
    reaction_type: reactionType,
  });
};

export const removeMessageReaction = (messageId) => {
  return Api.deleteRequest(`/v1.0/chat/messages/${messageId}/reactions`);
};

export const recallMessage = (messageId) => {
  return Api.postRequest(`/v1.0/chat/messages/${messageId}/recall`);
};

export const searchUserForChat = (params) => {
  return Api.getRequest("/v1.0/chat/search/users", params);
};

export const searchUserSuggestions = (params) => {
  return Api.getRequest("/v1.0/chat/search/user-suggestions", params);
};

export const forwardMessage = (messageId, params) => {
  return Api.postRequest(`/v1.0/chat/messages/${messageId}/forward`, params);
};

// Share a forum post into conversations as a quick message. The body of the
// message is built server-side from the topic.
export const sharePostToChat = (params) => {
  return Api.postRequest("/v1.0/chat/share/topic", params);
};

// Public Chat (accessible to everyone, no auth required)
export const getPublicChatMessages = (page = 1) => {
  return Api.getRequest(`/v1.0/chat/public/messages?page=${page}`);
};

export const getPublicChatMedia = (type, page = 1) => {
  return Api.getRequest(`/v1.0/chat/public/media`, { type, page });
};

export const sendPublicMessage = (params) => {
  return Api.postRequest("/v1.0/chat/public/messages", params);
};

export const sendPublicMessageWithFile = (formData) => {
  return Api.postFormDataRequest("/v1.0/chat/public/messages", formData);
};

export const getPublicChatParticipants = () => {
  return Api.getRequest("/v1.0/chat/public/participants");
};

// Comments
export const getReplies = (commentId) => {
  return Api.getRequest(`/v1.0/comments/${commentId}/replies`);
};

export const updateComment = (id, params) => {
  return Api.putRequest(`/v1.0/comments/${id}`, params);
};

export const destroyComment = (id) => {
  return Api.deleteRequest(`/v1.0/comments/${id}`);
};

export const getVotesForComment = (id) => {
  return Api.getRequest(`/v1.0/comments/${id}/votes`);
};

export const voteOnComment = (id, params) => {
  return Api.postRequest(`/v1.0/comments/${id}/votes`, params);
};

export const destroyCommentVote = (id) => {
  return Api.deleteRequest(`/v1.0/comments/${id}/votes`);
};

// Forum
export const getSubforumsByRole = () => {
  return Api.getRequest("/v1.0/forum/subforums");
};

export const getSubforumPosts = (subforum) => {
  return Api.getRequest(`/v1.0/forum/subforums/${subforum}/topics`);
};

export const getPostUrl = (params) => {
  return Api.getRequest("/v1.0/post-url", params);
};

// Search
export const search = (params) => {
  return Api.getRequest("/v1.0/search", params);
};

export const getSearchSuggestions = (params) => {
  return Api.getRequest("/v1.0/search/suggestions", params);
};

// Stories
export const getStories = () => {
  return Api.getRequest("/v1.0/stories");
};

export const createStory = (params) => {
  return Api.postFormDataRequest("/v1.0/stories", params);
};

export const getStory = (storyId) => {
  return Api.getRequest(`/v1.0/stories/${storyId}`);
};

export const deleteStory = (storyId) => {
  return Api.deleteRequest(`/v1.0/stories/${storyId}`);
};

export const reactToStory = (storyId, params) => {
  return Api.postRequest(`/v1.0/stories/${storyId}/react`, params);
};

export const removeStoryReaction = (storyId) => {
  return Api.deleteRequest(`/v1.0/stories/${storyId}/react`);
};

export const markStoryAsViewed = (storyId) => {
  return Api.postRequest(`/v1.0/stories/${storyId}/view`);
};

export const replyToStory = (storyId, params) => {
  return Api.postRequest(`/v1.0/stories/${storyId}/reply`, params);
};

// Topics
export const getComments = (id) => {
  return Api.getRequest(`/v1.0/topics/${id}/comments`);
};

export const getTrendingGifs = (params = {}) =>
  Api.getRequest("/v1.0/gifs/trending", params);

export const searchGifs = (params = {}) =>
  Api.getRequest("/v1.0/gifs/search", params);

export const addComment = (id, params) => {
  if (params instanceof FormData) {
    return Api.postFormDataRequest(`/v1.0/topics/${id}/comments`, params);
  }
  return Api.postRequest(`/v1.0/topics/${id}/comments`, params);
};

export const getViews = (id) => {
  return Api.getRequest(`/v1.0/topics/${id}/views`);
};

export const registerView = (id) => {
  return Api.postRequest(`/v1.0/topics/${id}/views`);
};

export const getVotes = (id) => {
  return Api.getRequest(`/v1.0/topics/${id}/votes`);
};

export const registerVote = (id, params) => {
  return Api.postRequest(`/v1.0/topics/${id}/votes`, params);
};

export const destroyTopicVote = (id) => {
  return Api.deleteRequest(`/v1.0/topics/${id}/votes`);
};

export const getSavedTopics = () => {
  return Api.getRequest("/v1.0/user/saved-topics");
};

export const saveTopicForUser = (params) => {
  return Api.postRequest("/v1.0/user/saved-topics", params);
};

export const destroySavedTopic = (id) => {
  return Api.deleteRequest(`/v1.0/user/saved-topics/${id}`);
};

// Users
export const getAvatar = (username) => {
  return Api.getRequest(`/v1.0/users/${username}/avatar`);
};

export const updateAvatar = (username, params) => {
  return Api.postFormDataRequest(`/v1.0/users/${username}/avatar`, params);
};

// Pro Plus: the member's own image as avatar / profile frame.
// formData: kind ("avatar" | "profile") + image.
export const uploadCustomFrame = (username, params) => {
  return Api.postFormDataRequest(`/v1.0/users/${username}/custom-frame`, params);
};

export const deleteCustomFrame = (username, kind) => {
  return Api.deleteRequest(`/v1.0/users/${username}/custom-frame/${kind}`);
};

export const getCover = (username) => {
  return Api.getRequest(`/v1.0/users/${username}/cover`);
};

export const updateCover = (username, params) => {
  return Api.postFormDataRequest(`/v1.0/users/${username}/cover`, params);
};

export const followUser = (username) => {
  return Api.postRequest(`/v1.0/users/${username}/follow`);
};

export const getProfile = (username) => {
  return Api.getRequest(`/v1.0/users/${username}/profile`);
};

export const getUserPosts = (username, page = 1, perPage = 10) => {
  return Api.getRequest(`/v1.0/users/${username}/posts?page=${page}&per_page=${perPage}`);
};

// Posts that make up a profile's "likes" total, sortable:
// newest | oldest | most_liked | least_liked
export const getUserLikedPosts = (username, page = 1, perPage = 10, sort = "newest") => {
  return Api.getRequest(
    `/v1.0/users/${username}/likes?page=${page}&per_page=${perPage}&sort=${sort}`
  );
};

export const getUserPhotos = (username, page = 1, perPage = 12) => {
  return Api.getRequest(
    `/v1.0/users/${username}/photos?page=${page}&per_page=${perPage}`
  );
};

export const getUserVideos = (username, page = 1, perPage = 12) => {
  return Api.getRequest(
    `/v1.0/users/${username}/videos?page=${page}&per_page=${perPage}`
  );
};

export const getStoryArchive = () => {
  return Api.getRequest("/v1.0/stories/archive");
};

export const updateProfile = (username, params) => {
  return Api.putRequest(`/v1.0/users/${username}/profile`, params);
};

export const unfollowUser = (username) => {
  return Api.deleteRequest(`/v1.0/users/${username}/unfollow`);
};

export const deleteAccount = (params) => {
  return Api.postRequest("/v1.0/user/delete-account", params);
};

// Notification Settings
export const getNotificationSettings = () => {
  return Api.getRequest("/v1.0/notification-settings");
};

export const updateNotificationSettings = (params) => {
  return Api.putRequest("/v1.0/notification-settings", params);
};

// Notifications
export const getNotifications = (params = {}) => {
  return Api.getRequest("/v1.0/notifications", params);
};

export const getUnreadNotificationCount = () => {
  return Api.getRequest("/v1.0/notifications/unread-count");
};

export const markNotificationAsRead = (id) => {
  return Api.postRequest(`/v1.0/notifications/${id}/read`);
};

export const markAllNotificationsAsRead = () => {
  return Api.postRequest("/v1.0/notifications/read-all");
};

export const deleteNotification = (id) => {
  return Api.deleteRequest(`/v1.0/notifications/${id}`);
};

// Push Notification Subscriptions
export const subscribeToPushNotifications = (subscription) => {
  return Api.postRequest("/v1.0/notifications/subscribe", subscription);
};

export const unsubscribeFromPushNotifications = (endpoint = null) => {
  return Api.deleteRequest("/v1.0/notifications/unsubscribe", {
    endpoint: endpoint,
  });
};

export const getNotificationSubscriptions = () => {
  return Api.getRequest("/v1.0/notifications/subscriptions");
};

export const getVapidPublicKey = () => {
  return Api.getRequest("/v1.0/notifications/vapid-public-key");
};

// Study Materials
export const getStudyMaterials = (params = "") => {
  return Api.getRequest(`/v1.0/study-materials${params ? `?${params}` : ""}`);
};

export const getStudyMaterial = (id) => {
  return Api.getRequest(`/v1.0/study-materials/${id}`);
};

export const createStudyMaterial = (params) => {
  return Api.postRequest("/v1.0/study-materials", params);
};

export const updateStudyMaterial = (id, params) => {
  return Api.putRequest(`/v1.0/study-materials/${id}`, params);
};

export const deleteStudyMaterial = (id) => {
  return Api.deleteRequest(`/v1.0/study-materials/${id}`);
};

export const purchaseMaterial = (id) => {
  return Api.postRequest(`/v1.0/study-materials/${id}/purchase`);
};

export const downloadMaterial = (id) => {
  return Api.getRequest(`/v1.0/study-materials/${id}/download`);
};

export const viewMaterial = (id) => {
  return Api.postRequest(`/v1.0/study-materials/${id}/view`);
};

export const getMaterialPreview = (id) => {
  return Api.getRequest(`/v1.0/study-materials/${id}/preview`);
};

export const getUserStudyMaterials = (username) => {
  return Api.getRequest(`/v1.0/users/${username}/study-materials`);
};

// Study Material Ratings
export const rateMaterial = (materialId, params) => {
  return Api.postRequest(`/v1.0/study-materials/${materialId}/ratings`, params);
};

export const updateRating = (id, params) => {
  return Api.putRequest(`/v1.0/ratings/${id}`, params);
};

export const deleteRating = (id) => {
  return Api.deleteRequest(`/v1.0/ratings/${id}`);
};

export const getMaterialRatings = (materialId, params = "") => {
  return Api.getRequest(
    `/v1.0/study-materials/${materialId}/ratings${params ? `?${params}` : ""}`
  );
};

// Gift points to another member. Pass `topic_id` (the post's author gets
// the points - works for anonymous posts too) or `username`.
export const giftPoints = (params) => {
  return Api.postRequest("/v1.0/points/gift", params);
};

// Wallet
export const getWalletBalance = () => {
  return Api.getRequest("/v1.0/wallet/balance");
};

export const getWalletTransactions = (params = "") => {
  return Api.getRequest(
    `/v1.0/wallet/transactions${params ? `?${params}` : ""}`
  );
};

export const requestWithdrawal = (params) => {
  return Api.postRequest("/v1.0/wallet/withdrawal-request", params);
};

export const getWithdrawalRequests = () => {
  return Api.getRequest("/v1.0/wallet/withdrawal-requests");
};

export const cancelWithdrawalRequest = (id) => {
  return Api.postRequest(`/v1.0/wallet/withdrawal-requests/${id}/cancel`);
};

export const getWithdrawalHistory = () => {
  return Api.getRequest("/v1.0/wallet/withdrawal-history");
};

export const createDepositRequest = (params) => {
  return Api.postRequest("/v1.0/wallet/deposit-request", params);
};

// Study Material Categories
export const getStudyMaterialCategories = () => {
  return Api.getRequest("/v1.0/study-material-categories");
};

export const getStudyMaterialCategory = (id) => {
  return Api.getRequest(`/v1.0/study-material-categories/${id}`);
};
// Gift Shop
export const getShopProducts = (params = "") => {
  return Api.getRequest(`/v1.0/shop/products${params ? `?${params}` : ""}`);
};

export const getShopProduct = (id) => {
  return Api.getRequest(`/v1.0/shop/products/${id}`);
};

export const getShopCategories = () => {
  return Api.getRequest("/v1.0/shop/categories");
};

export const placeShopOrder = (params) => {
  return Api.postRequest("/v1.0/shop/orders", params);
};

export const getMyShopOrders = (params = "") => {
  return Api.getRequest(`/v1.0/shop/my-orders${params ? `?${params}` : ""}`);
};

// Student Verification (eKYC)
export const getStudentVerificationStatus = () => Api.getRequest("/v1.0/student-verification/status");
export const submitStudentVerification = (params) => Api.postRequest("/v1.0/student-verification", params);

// Admin - Student Verifications
export const adminGetStudentVerifications = (params) => Api.getRequest("/v1.0/admin/student-verifications", params);
export const adminApproveStudentVerification = (id) => Api.postRequest(`/v1.0/admin/student-verifications/${id}/approve`);
export const adminRejectStudentVerification = (id, params) => Api.postRequest(`/v1.0/admin/student-verifications/${id}/reject`, params);
export const adminRevokeStudentVerification = (userId) => Api.postRequest(`/v1.0/admin/student-verifications/revoke/${userId}`);
export const adminDeleteStudentVerification = (id) => Api.deleteRequest(`/v1.0/admin/student-verifications/${id}`);

// AI moderation queue
export const adminGetModerationQueue = (params) => Api.getRequest("/v1.0/admin/moderation", params);
export const adminGetModerationStats = () => Api.getRequest("/v1.0/admin/moderation/stats");
export const adminApproveModeration = (id, params) => Api.postRequest(`/v1.0/admin/moderation/${id}/approve`, params);
export const adminRejectModeration = (id, params) => Api.postRequest(`/v1.0/admin/moderation/${id}/reject`, params);
export const adminDeleteModeration = (id) => Api.deleteRequest(`/v1.0/admin/moderation/${id}`);

// Mention suggestions
export const getMentionSuggestions = (query) => {
  return Api.getRequest(`/v1.0/mention-suggestions?q=${encodeURIComponent(query)}`);
};

export const getConversationMentionSuggestions = (conversationId, query) => {
  return Api.getRequest(`/v1.0/chat/conversations/${conversationId}/mention-suggestions?q=${encodeURIComponent(query)}`);
};

// In-app feedback (bug reports & suggestions)
export const submitFeedback = (params) => Api.postRequest("/v1.0/feedback", params);
export const getMyFeedback = (params) => Api.getRequest("/v1.0/feedback/mine", params);
export const adminGetFeedback = (params) => Api.getRequest("/v1.0/admin/feedback", params);
export const adminGetFeedbackStats = () => Api.getRequest("/v1.0/admin/feedback/stats");
export const adminUpdateFeedback = (id, params) => Api.patchRequest(`/v1.0/admin/feedback/${id}`, params);
export const adminDeleteFeedback = (id) => Api.deleteRequest(`/v1.0/admin/feedback/${id}`);

// App Configuration & Launcher Icon / OTA
export const adminGetAds = () => Api.getRequest("/v1.0/admin/ads");
export const adminCreateAd = (data) => Api.postRequest("/v1.0/admin/ads", data);
export const adminUpdateAd = (id, data) => Api.putRequest(`/v1.0/admin/ads/${id}`, data);
export const adminDeleteAd = (id) => Api.deleteRequest(`/v1.0/admin/ads/${id}`);
export const getAppConfig = () => Api.getRequest("/v1.0/app/config");
export const adminUpdateAppIcon = (params) => Api.postRequest("/v1.0/admin/app-icon", params);
export const adminUpdateAppOta = (params) => Api.postRequest("/v1.0/admin/app-ota", params);
export const adminToggleHideFromLatest = (topicId) => Api.putRequest(`/v1.0/admin/topics/${topicId}/hide-from-latest`);

// Reports
export const reportContent = (params) => {
  return Api.postRequest("/v1.0/reports", params);
};

export const getReports = (params = {}) => {
  return Api.getRequest("/v1.0/reports", params);
};

export const getReportStats = () => {
  return Api.getRequest("/v1.0/reports/stats");
};

export const reviewReport = (id, params) => {
  return Api.postRequest(`/v1.0/reports/${id}/review`, params);
};

export const deleteReport = (id) => {
  return Api.deleteRequest(`/v1.0/reports/${id}`);
};

// Blocking
export const blockUser = (userId) => {
  return Api.postRequest("/v1.0/users/block", { blocked_user_id: userId });
};

export const unblockUser = (userId) => {
  return Api.postRequest("/v1.0/users/unblock", { blocked_user_id: userId });
};

export const getBlockedUsers = () => {
  return Api.getRequest("/v1.0/users/blocked");
};

// Games
export const getGames = (params = "") => {
  return Api.getRequest(`/v1.0/games${params ? `?${params}` : ""}`);
};

export const getGame = (slug) => {
  return Api.getRequest(`/v1.0/games/${slug}`);
};

export const getRandomGame = (platform) => {
  return Api.getRequest(`/v1.0/games/random${platform ? `?platform=${platform}` : ""}`);
};

export const getGameLeaderboard = (period = "week") => {
  return Api.getRequest(`/v1.0/games/leaderboard?period=${period}`);
};

// Ad-free game address on game.chuyenbienhoa.com with a ticket that loads and
// saves this player's progress (signed-in players only).
export const getGamePlayTicket = (slug) => {
  return Api.postRequest(`/v1.0/games/${slug}/play-ticket`);
};

export const startGameSession = (slug) => {
  return Api.postRequest(`/v1.0/games/${slug}/sessions`);
};

export const gameSessionHeartbeat = (sessionId) => {
  return Api.postRequest(`/v1.0/games/sessions/${sessionId}/heartbeat`);
};

export const endGameSession = (sessionId) => {
  return Api.postRequest(`/v1.0/games/sessions/${sessionId}/end`);
};

export const getGameNowPlaying = () => {
  return Api.getRequest("/v1.0/games/now-playing");
};

// Quiz
export const getQuizTopics = () => {
  return Api.getRequest("/v1.0/quiz/topics");
};

export const startQuiz = (count, difficulty, topic, grade, customTopic) => {
  return Api.postRequest("/v1.0/quiz/start", {
    count,
    difficulty,
    topic,
    grade,
    custom_topic: customTopic,
  });
};

export const submitQuiz = (quizSetId, answers) => {
  return Api.postRequest(`/v1.0/quiz/${quizSetId}/submit`, { answers });
};

export const answerQuizQuestion = (quizSetId, id, answer) => {
  return Api.postRequest(`/v1.0/quiz/${quizSetId}/answer`, { id, answer });
};

export const getQuizLeaderboard = (period = "week") => {
  return Api.getRequest(`/v1.0/quiz/leaderboard?period=${period}`);
};

export const joinQuiz = (quizSetId) => {
  return Api.postRequest(`/v1.0/quiz/${quizSetId}/join`, {});
};

export const restartQuiz = (quizSetId) => {
  return Api.postRequest(`/v1.0/quiz/${quizSetId}/restart`, {});
};

export const createCustomQuiz = (formData) => {
  return Api.postFormDataRequest("/v1.0/quiz/custom", formData);
};

// Admin panel
export const adminGetOverview = () => Api.getRequest("/v1.0/admin/overview");

export const adminGetTopics = (params) => Api.getRequest("/v1.0/admin/topics", params);
export const adminUpdateTopic = (id, params) => Api.patchRequest(`/v1.0/admin/topics/${id}`, params);
export const adminDeleteTopic = (id) => Api.deleteRequest(`/v1.0/admin/topics/${id}`);

export const adminGetComments = (params) => Api.getRequest("/v1.0/admin/comments", params);
export const adminDeleteComment = (id) => Api.deleteRequest(`/v1.0/admin/comments/${id}`);

export const adminGetUsers = (params) => Api.getRequest("/v1.0/admin/users", params);
// params: FormData (username, name, optional password, optional avatar file)
export const adminCreateUser = (formData) => Api.postFormDataRequest("/v1.0/admin/users", formData);
export const adminUpdateUser = (id, params) => Api.patchRequest(`/v1.0/admin/users/${id}`, params);
export const adminDeleteUser = (id) => Api.deleteRequest(`/v1.0/admin/users/${id}`);
export const adminBanUser = (id, params) => Api.postRequest(`/v1.0/admin/users/${id}/ban`, params);
export const adminUnbanUser = (id) => Api.postRequest(`/v1.0/admin/users/${id}/unban`);
export const adminResetUserPassword = (id) => Api.postRequest(`/v1.0/admin/users/${id}/reset-password`);
export const adminResetUserTwoFactor = (id) => Api.postRequest(`/v1.0/admin/users/${id}/reset-two-factor`);
// Returns { token, user } for the account, shaped like a login response.
export const adminImpersonateUser = (id) => Api.postRequest(`/v1.0/admin/users/${id}/impersonate`);
// Takes down a member's uploaded frames (avatar and profile). Fails only
// when the account has neither.
export const adminRemoveCustomFrames = async (id) => {
  const results = await Promise.allSettled(
    ["avatar", "profile"].map((kind) => Api.deleteRequest(`/v1.0/admin/users/${id}/custom-frames/${kind}`))
  );
  const removed = results.find((result) => result.status === "fulfilled");
  if (!removed) throw results[0].reason;
  return removed.value;
};

export const adminGetPendingDeposits = (params) => Api.getRequest("/v1.0/admin/pending-deposits", params);
export const adminApproveDeposit = (id) => Api.postRequest(`/v1.0/admin/pending-deposits/${id}/approve`);
export const adminExpireDeposit = (id) => Api.postRequest(`/v1.0/admin/pending-deposits/${id}/expire`);
export const adminDeleteDeposit = (id) => Api.deleteRequest(`/v1.0/admin/pending-deposits/${id}`);

// Audit log: who changed what (read-only, except an entry's status)
export const adminGetAuditLogs = (params) => Api.getRequest("/v1.0/admin/audit-logs", params);
export const adminGetAuditLogActionTypes = () => Api.getRequest("/v1.0/admin/audit-logs/action-types");
export const adminUpdateAuditLogStatus = (id, params) => Api.patchRequest(`/v1.0/admin/audit-logs/${id}`, params);
export const adminGetWithdrawals = (params) => Api.getRequest("/v1.0/admin/withdrawal-requests", params);
export const adminApproveWithdrawal = (id, params) => Api.postRequest(`/v1.0/admin/withdrawal-requests/${id}/approve`, params);
export const adminRejectWithdrawal = (id, params) => Api.postRequest(`/v1.0/admin/withdrawal-requests/${id}/reject`, params);
export const adminDeleteWithdrawal = (id) => Api.deleteRequest(`/v1.0/admin/withdrawal-requests/${id}`);

export const adminGetShopCategories = (params) => Api.getRequest("/v1.0/admin/shop/categories", params);
export const adminSaveShopCategory = (id, params) =>
  id ? Api.putRequest(`/v1.0/admin/shop/categories/${id}`, params) : Api.postRequest("/v1.0/admin/shop/categories", params);
export const adminDeleteShopCategory = (id) => Api.deleteRequest(`/v1.0/admin/shop/categories/${id}`);

export const adminGetForumCategories = (params) => Api.getRequest("/v1.0/admin/forum/categories", params);
export const adminSaveForumCategory = (id, params) =>
  id ? Api.putRequest(`/v1.0/admin/forum/categories/${id}`, params) : Api.postRequest("/v1.0/admin/forum/categories", params);
export const adminDeleteForumCategory = (id) => Api.deleteRequest(`/v1.0/admin/forum/categories/${id}`);

export const adminGetForumSubforums = (params) => Api.getRequest("/v1.0/admin/forum/subforums", params);
export const adminSaveForumSubforum = (id, params) =>
  id ? Api.putRequest(`/v1.0/admin/forum/subforums/${id}`, params) : Api.postRequest("/v1.0/admin/forum/subforums", params);
export const adminDeleteForumSubforum = (id) => Api.deleteRequest(`/v1.0/admin/forum/subforums/${id}`);

export const adminGetShopProducts = (params) => Api.getRequest("/v1.0/admin/shop/products", params);
export const adminSaveShopProduct = (id, params) =>
  id ? Api.putRequest(`/v1.0/admin/shop/products/${id}`, params) : Api.postRequest("/v1.0/admin/shop/products", params);
export const adminDeleteShopProduct = (id) => Api.deleteRequest(`/v1.0/admin/shop/products/${id}`);

export const adminGetShopOrders = (params) => Api.getRequest("/v1.0/admin/shop/orders", params);
export const adminUpdateShopOrder = (id, params) => Api.patchRequest(`/v1.0/admin/shop/orders/${id}`, params);
export const adminDeleteShopOrder = (id) => Api.deleteRequest(`/v1.0/admin/shop/orders/${id}`);

export const adminGetStudyMaterials = (params) => Api.getRequest("/v1.0/admin/study-materials", params);
export const adminUpdateStudyMaterial = (id, params) => Api.patchRequest(`/v1.0/admin/study-materials/${id}`, params);
export const adminDeleteStudyMaterial = (id) => Api.deleteRequest(`/v1.0/admin/study-materials/${id}`);

export const adminGetBroadcasts = (params) => Api.getRequest("/v1.0/admin/broadcasts", params);
export const adminGetBroadcastAudience = (params) => Api.getRequest("/v1.0/admin/broadcasts/audience", params);
export const adminSendBroadcast = (params) => Api.postRequest("/v1.0/admin/broadcasts", params);
export const adminDeleteBroadcast = (id) => Api.deleteRequest(`/v1.0/admin/broadcasts/${id}`);

export const adminGetConversations = (params) => Api.getRequest("/v1.0/admin/conversations", params);
export const adminGetConversationMessages = (id, params) => Api.getRequest(`/v1.0/admin/conversations/${id}/messages`, params);
export const adminSearchMessages = (params) => Api.getRequest("/v1.0/admin/messages/search", params);
export const adminGetMessageAccessLogs = (params) => Api.getRequest("/v1.0/admin/messages/access-logs", params);
export const adminDeleteConversation = (id) => Api.deleteRequest(`/v1.0/admin/conversations/${id}`);
// purge=1 wipes the row instead of soft-deleting it (used on already-deleted messages).
export const adminDeleteMessage = (id, purge = false) =>
  Api.deleteRequest(`/v1.0/admin/messages/${id}${purge ? "?purge=1" : ""}`);

// Moderation actions on a piece of content (content_type: topic | comment |
// message | story). Both notify the author; report_id closes that report.
export const adminWarnContent = (params) => Api.postRequest("/v1.0/admin/moderation-actions/warn", params);
export const adminRemoveContent = (params) => Api.postRequest("/v1.0/admin/moderation-actions/remove", params);

// Student / class violation reports (the app's multi-step report form)
export const adminGetViolationReports = (params) => Api.getRequest("/v1.0/admin/violation-reports", params);
export const adminReviewViolationReport = (id, params) =>
  Api.postRequest(`/v1.0/admin/violation-reports/${id}/review`, params);
export const adminDeleteViolationReport = (id) => Api.deleteRequest(`/v1.0/admin/violation-reports/${id}`);

// WebRTC Voice & Video Call Endpoints
export const getIceServers = () => Api.getRequest("/v1.0/chat/ice-servers");
// sinceSeq: only newer signals (no stale replays, smaller response); 0 = everything.
export const getActiveCall = (callId = null, sinceSeq = 0) => {
  const params = [];
  if (callId) params.push(`call_id=${encodeURIComponent(callId)}`);
  if (sinceSeq > 0) params.push(`since_seq=${sinceSeq}`);
  return Api.getRequest(`/v1.0/chat/calls/active${params.length ? `?${params.join("&")}` : ""}`);
};
export const initiateCall = (conversationId, type = "audio") =>
  Api.postRequest(`/v1.0/chat/conversations/${conversationId}/call/initiate`, { type });
export const answerCall = (callId) =>
  Api.postRequest(`/v1.0/chat/calls/${callId}/answer`);
export const rejectCall = (callId, reason = "rejected") =>
  Api.postRequest(`/v1.0/chat/calls/${callId}/reject`, { reason });
export const endCall = (callId) =>
  Api.postRequest(`/v1.0/chat/calls/${callId}/end`);
export const sendCallSignal = (callId, type, payload) =>
  Api.postRequest(`/v1.0/chat/calls/${callId}/signal`, { type, payload });

// Print Requests (user endpoints)
export const getPrintRequests = (params) => Api.getRequest("/v1.0/print-requests", params);
export const getPrintRequest = (id) => Api.getRequest(`/v1.0/print-requests/${id}`);
export const createPrintRequest = (params) => Api.postRequest("/v1.0/print-requests", params);
export const updatePrintRequest = (id, params) => Api.putRequest(`/v1.0/print-requests/${id}`, params);
export const cancelPrintRequest = (id) => Api.postRequest(`/v1.0/print-requests/${id}/cancel`);

// Print Requests (admin endpoints)
export const adminGetPrintRequests = (params) => Api.getRequest("/v1.0/admin/print-requests", params);
export const adminGetPrintRequest = (id) => Api.getRequest(`/v1.0/admin/print-requests/${id}`);
// The document itself as a Blob (preview / print from a same-origin object URL).
export const adminGetPrintRequestFile = (id) =>
  axiosInstance.get(`/v1.0/admin/print-requests/${id}/file`, { responseType: "blob" });
export const adminUpdatePrintRequestStatus = (id, params) =>
  Api.putRequest(`/v1.0/admin/print-requests/${id}/status`, params);
export const adminAssignPrintRequest = (id, params) =>
  Api.postRequest(`/v1.0/admin/print-requests/${id}/assign`, params);
export const adminDeletePrintRequest = (id) => Api.deleteRequest(`/v1.0/admin/print-requests/${id}`);

// Exam score lookup (the API proxies the Sở GD&ĐT Ninh Bình sites)
export const getExamScoreConfig = (source) => {
  return Api.getRequest(`/v1.0/exam-scores/${source}/config`);
};

export const getExamScoreCaptcha = (source) => {
  return Api.getRequest(`/v1.0/exam-scores/${source}/captcha`);
};

export const searchExamScore = (source, params) => {
  return Api.postRequest(`/v1.0/exam-scores/${source}/search`, params);
};

export const searchGrade10Score = (sbd) => {
  return Api.getRequest("/v1.0/exam-scores/ninh-binh-10/search", { sbd });
};

// Class timetable (one per account, shared with the app; vaolop.app format)
export const getTimetable = () => Api.getRequest("/v1.0/timetable");
export const getTimetableDemo = () => Api.getRequest("/v1.0/timetable/demo");
export const saveTimetable = (data) => Api.putRequest("/v1.0/timetable", { data });
export const resetTimetable = () => Api.deleteRequest("/v1.0/timetable");
// AI reads a timetable from text and/or a photo; returns { data, note } without saving.
export const aiImportTimetable = (formData) =>
  Api.postFormDataRequest("/v1.0/timetable/ai-import", formData, { timeout: 90000, skipApiDown: true });

// Anonymous confessions for CBH Youth Online Facebook page
export const submitConfession = (formData) =>
  Api.postFormDataRequest("/v1.0/confessions", formData);
export const adminGetConfessions = (params) => Api.getRequest("/v1.0/admin/confessions", params);
export const adminGetConfessionStats = () => Api.getRequest("/v1.0/admin/confessions/stats");
export const adminGetConfessionSettings = () => Api.getRequest("/v1.0/admin/confessions/settings");
export const adminUpdateConfessionSettings = (params) =>
  Api.putRequest("/v1.0/admin/confessions/settings", params);
export const adminResetConfessionSettings = () =>
  Api.postRequest("/v1.0/admin/confessions/settings/reset");
export const adminUpdateConfession = (id, params) =>
  Api.patchRequest(`/v1.0/admin/confessions/${id}`, params);
export const adminApproveConfession = (id, params = {}) =>
  Api.postRequest(`/v1.0/admin/confessions/${id}/approve`, params);
export const adminScheduleConfession = (id, params) =>
  Api.postRequest(`/v1.0/admin/confessions/${id}/schedule`, params);
export const adminPublishConfessionToFacebook = (id, params = {}) =>
  Api.postRequest(`/v1.0/admin/confessions/${id}/publish-facebook`, params);
export const adminPublishBatchConfessionsToFacebook = (params) =>
  Api.postRequest("/v1.0/admin/confessions/publish-batch", params);
export const adminMarkConfessionPosted = (id, params = {}) =>
  Api.postRequest(`/v1.0/admin/confessions/${id}/mark-posted`, params);
export const adminDeleteConfession = (id) =>
  Api.deleteRequest(`/v1.0/admin/confessions/${id}`);

// CBH Wrapped annual stats
export const getWrappedStats = (year = getWrappedYear()) => {
  return Api.getRequest("/v1.0/wrapped", { year });
};
