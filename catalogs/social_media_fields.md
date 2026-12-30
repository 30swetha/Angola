# Social Media User Data Field Catalog — Facebook & Instagram

Modelled schema matching the structure, depth, and probe-visibility taxonomy of the uploaded Excel catalogs (`Observable`, `Inferred`, `App-side only`).
Applies to:
- **Facebook** (`app_facebook`)
- **Instagram** (`app_instagram`)

---

## Common Schema Structure
Columns: `Category | Field Name | Data Type | Description | Probe Visibility`

### 01 | Account and Profile
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Account and Profile | user_id | VARCHAR(64) | Unique internal social account identifier | App-side only |
| Account and Profile | username | VARCHAR(64) | Public handle or profile vanity slug | App-side only |
| Account and Profile | display_name | VARCHAR(120) | Profile display name | App-side only |
| Account and Profile | account_type | ENUM | personal, creator, business | App-side only |
| Account and Profile | account_created_at | TIMESTAMP | Account registration timestamp (UTC) | App-side only |
| Account and Profile | account_age_days | INTEGER | Days since account registration | App-side only |
| Account and Profile | email_verified | BOOLEAN | Whether email address is verified | App-side only |
| Account and Profile | phone_verified | BOOLEAN | Whether mobile number is verified | App-side only |
| Account and Profile | verified_badge_flag | BOOLEAN | Blue/meta verified badge status | App-side only |
| Account and Profile | bio_length_chars | INTEGER | Length of profile bio text | App-side only |
| Account and Profile | profile_photo_flag | BOOLEAN | Whether profile avatar is set | App-side only |
| Account and Profile | follower_count | INTEGER | Total follower / friend count | App-side only |
| Account and Profile | following_count | INTEGER | Total accounts followed | App-side only |
| Account and Profile | mutual_connections_count | INTEGER | Mutual friend/follower count | App-side only |
| Account and Profile | primary_language | VARCHAR(10) | Profile primary language (pt, en, etc.) | App-side only |
| Account and Profile | country_code | CHAR(2) | Registered ISO country code (AO) | App-side only |
| Account and Profile | account_status | ENUM | active, restricted, suspended, deactivated | App-side only |

### 02 | Authentication and Security
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Authentication and Security | login_method | ENUM | password, phone_otp, sso, passkey, token_refresh | App-side only |
| Authentication and Security | two_factor_enabled | BOOLEAN | 2FA protection enabled flag | App-side only |
| Authentication and Security | two_factor_method | ENUM | sms, authenticator_app, none | App-side only |
| Authentication and Security | last_login_at | TIMESTAMP | Most recent login timestamp | App-side only |
| Authentication and Security | failed_login_attempts_24h | INTEGER | Failed login count in trailing 24 hours | App-side only |
| Authentication and Security | active_sessions_count | INTEGER | Concurrent authenticated device sessions | App-side only |
| Authentication and Security | trusted_devices_count | INTEGER | Number of recognized trusted devices | App-side only |
| Authentication and Security | password_last_changed_days | INTEGER | Days since last credential change | App-side only |
| Authentication and Security | security_challenge_triggered | BOOLEAN | Captcha/checkpoint triggered in session | App-side only |
| Authentication and Security | suspicious_login_alert_flag | BOOLEAN | Unrecognized login alert issued | App-side only |

### 03 | Device and App Install
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Device and App Install | device_id | VARCHAR(64) | Persistent hashed device identifier | App-side only |
| Device and App Install | device_type | ENUM | smartphone, tablet, web_desktop | App-side only |
| Device and App Install | device_make | VARCHAR(50) | Hardware manufacturer | Observable |
| Device and App Install | device_model | VARCHAR(80) | Hardware model name | Observable |
| Device and App Install | os_name | ENUM | Android, iOS, Web | Observable |
| Device and App Install | os_version | VARCHAR(20) | OS version string | App-side only |
| Device and App Install | app_version | VARCHAR(30) | Installed social app build version | App-side only |
| Device and App Install | app_install_source | ENUM | Google Play, Apple App Store, Preloaded, Web | App-side only |
| Device and App Install | app_install_ts | TIMESTAMP | Initial app installation timestamp | App-side only |
| Device and App Install | lite_app_flag | BOOLEAN | Whether using Lite version (e.g. FB Lite / IG Lite) | Inferred |
| Device and App Install | device_ram_mb | INTEGER | Total device RAM in MB | App-side only |
| Device and App Install | device_storage_free_mb | INTEGER | Available storage on handset | App-side only |
| Device and App Install | push_token_active | BOOLEAN | Valid APNS/FCM notification token present | App-side only |

### 04 | Onboarding and Preferences
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Onboarding and Preferences | onboarding_completed | BOOLEAN | Whether initial onboarding finished | App-side only |
| Onboarding and Preferences | contacts_synced_flag | BOOLEAN | Address book contact sync enabled | App-side only |
| Onboarding and Preferences | interest_topics_selected | ARRAY<VARCHAR> | Topics selected during onboarding | App-side only |
| Onboarding and Preferences | data_saver_mode_enabled | BOOLEAN | Reduced media bitrate / data saver mode | Inferred |
| Onboarding and Preferences | autoplay_video_setting | ENUM | always, wifi_only, never | App-side only |
| Onboarding and Preferences | dark_mode_enabled | BOOLEAN | UI dark theme active | App-side only |
| Onboarding and Preferences | content_sensitivity_filter | ENUM | standard, less, more | App-side only |

### 05 | Sessions and App Usage
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Sessions and App Usage | session_id | VARCHAR(64) | Unique app session identifier | Inferred |
| Sessions and App Usage | session_start_ts | TIMESTAMP | Session start UTC timestamp | Inferred |
| Sessions and App Usage | session_end_ts | TIMESTAMP | Session end UTC timestamp | Inferred |
| Sessions and App Usage | session_duration_sec | INTEGER | Active foreground session duration | Inferred |
| Sessions and App Usage | entry_point | ENUM | app_icon, push_notification, deep_link, share_intent | App-side only |
| Sessions and App Usage | background_refresh_count | INTEGER | Background feed prefetch polls | Inferred |
| Sessions and App Usage | screen_transitions_count | INTEGER | Number of tab/screen switches | App-side only |
| Sessions and App Usage | primary_tab_used | ENUM | home_feed, reels, stories, messages, search, marketplace | App-side only |
| Sessions and App Usage | time_of_day_bucket | ENUM | morning, afternoon, evening, night | Observable |
| Sessions and App Usage | sessions_count_7d | INTEGER | Rolling 7-day session count | Inferred |
| Sessions and App Usage | active_days_30d | INTEGER | Distinct active days in last 30 days | Inferred |
| Sessions and App Usage | avg_daily_minutes_30d | FLOAT | Average daily foreground minutes | Inferred |

### 06 | Feed, Story and Reel View Events
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Feed, Story and Reel View Events | view_event_id | VARCHAR(64) | Unique media impression/view ID | App-side only |
| Feed, Story and Reel View Events | content_surface | ENUM | home_feed, stories, reels, explore, watch_tab, groups | App-side only |
| Feed, Story and Reel View Events | content_id | VARCHAR(64) | Viewed post, story, or reel ID | App-side only |
| Feed, Story and Reel View Events | content_type | ENUM | photo, carousel, short_video_reel, live_stream, text_post, link | Inferred |
| Feed, Story and Reel View Events | creator_id | VARCHAR(64) | Author/creator account ID | App-side only |
| Feed, Story and Reel View Events | creator_tier | ENUM | friend, micro_influencer, macro_creator, brand_page, media | App-side only |
| Feed, Story and Reel View Events | feed_items_viewed | INTEGER | Number of feed items scrolled in session | App-side only |
| Feed, Story and Reel View Events | stories_viewed_count | INTEGER | Number of ephemeral stories viewed | App-side only |
| Feed, Story and Reel View Events | story_completion_rate | FLOAT | Fraction of stories watched to completion | App-side only |
| Feed, Story and Reel View Events | reels_watched_count | INTEGER | Short-form reels watched in session | Inferred |
| Feed, Story and Reel View Events | reel_avg_watch_sec | FLOAT | Mean watch time per reel | Inferred |
| Feed, Story and Reel View Events | reel_loop_count | INTEGER | Number of reel replays/loops | App-side only |
| Feed, Story and Reel View Events | video_resolution_mode | ENUM | 360p, 480p, 720p, 1080p | Inferred |
| Feed, Story and Reel View Events | dwell_time_sec | FLOAT | Total view dwell time on item | App-side only |
| Feed, Story and Reel View Events | scroll_depth_items | INTEGER | Deepest scroll position reached | App-side only |
| Feed, Story and Reel View Events | content_category | ENUM | entertainment, sports, music, comedy, news, lifestyle, commerce | App-side only |

### 07 | Post, Like, Comment and Share Events
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Post, Like, Comment and Share Events | interaction_id | VARCHAR(64) | Unique engagement event identifier | App-side only |
| Post, Like, Comment and Share Events | posts_created_count | INTEGER | Posts/stories/reels published in session | Inferred |
| Post, Like, Comment and Share Events | post_media_upload_mb | FLOAT | Media upload size in MB | Observable |
| Post, Like, Comment and Share Events | likes_reactions_count | INTEGER | Likes or emoji reactions given | App-side only |
| Post, Like, Comment and Share Events | comments_posted_count | INTEGER | Comments written in session | App-side only |
| Post, Like, Comment and Share Events | shares_reposts_count | INTEGER | Posts/reels shared externally or via DM | App-side only |
| Post, Like, Comment and Share Events | saves_bookmarks_count | INTEGER | Posts saved/bookmarked | App-side only |
| Post, Like, Comment and Share Events | hashtags_used_count | INTEGER | Hashtags attached to published posts | App-side only |
| Post, Like, Comment and Share Events | mentions_count | INTEGER | Account @mentions in posts/comments | App-side only |
| Post, Like, Comment and Share Events | engagement_rate_30d | FLOAT | Ratio of engaged views to total views | App-side only |

### 08 | Messaging and DM Metadata
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Messaging and DM Metadata | dm_threads_active_count | INTEGER | Active direct message threads in session | App-side only |
| Messaging and DM Metadata | messages_sent_count | INTEGER | Outbound messages sent (text/media) | Inferred |
| Messaging and DM Metadata | messages_received_count | INTEGER | Inbound messages received | Inferred |
| Messaging and DM Metadata | voice_notes_sent_count | INTEGER | Audio voice messages sent | Inferred |
| Messaging and DM Metadata | media_shared_in_dm_count | INTEGER | Photos/videos/reels sent in DM | Inferred |
| Messaging and DM Metadata | voice_call_minutes | FLOAT | In-app VoIP audio call duration | Inferred |
| Messaging and DM Metadata | video_call_minutes | FLOAT | In-app video call duration | Inferred |
| Messaging and DM Metadata | group_chats_count | INTEGER | Active group chat memberships | App-side only |
| Messaging and DM Metadata | message_delivery_latency_ms | INTEGER | End-to-end DM delivery delay | Inferred |
| Messaging and DM Metadata | encryption_protocol | ENUM | E2EE_SIGNAL, TLS_ONLY | App-side only |

### 09 | Marketplace, Commerce and Creator Monetization
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Marketplace and Commerce | marketplace_views_count | INTEGER | Commerce/Shop/Marketplace listings viewed | App-side only |
| Marketplace and Commerce | seller_inquiries_sent | INTEGER | Messages sent to marketplace sellers | App-side only |
| Marketplace and Commerce | shop_checkout_clicks | INTEGER | Outbound/in-app shop checkout clicks | App-side only |
| Marketplace and Commerce | creator_payout_eligible | BOOLEAN | Account eligible for creator monetization | App-side only |
| Marketplace and Commerce | badges_gifts_sent_kz | DECIMAL(12,2) | Virtual gifts/stars spent in Angola Kwanzas | App-side only |

### 10 | Advertising and Sponsored Content
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Advertising | ad_impressions_count | INTEGER | Sponsored posts/ads displayed | Inferred |
| Advertising | ad_clicks_count | INTEGER | Ad CTA clicks in session | App-side only |
| Advertising | ad_video_views_3s | INTEGER | Video ads viewed >= 3 seconds | App-side only |
| Advertising | ad_skip_count | INTEGER | Skippable ads dismissed | App-side only |
| Advertising | ad_hide_or_report_count | INTEGER | Ads hidden or flagged by user | App-side only |
| Advertising | ad_conversion_flag | BOOLEAN | Downstream purchase/signup attributed to ad | App-side only |
| Advertising | ad_category_top | ENUM | telecom, retail, fintech, gaming, food, travel | App-side only |
| Advertising | personalized_ads_opt_in | BOOLEAN | User consented to behavioral ad targeting | App-side only |
| Advertising | estimated_ad_revenue_usd | DECIMAL(8,4) | Estimated ad impression value | App-side only |

### 11 | Notifications and Marketing
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Notifications and Marketing | push_notifications_sent | INTEGER | Push alerts delivered in 24h | App-side only |
| Notifications and Marketing | push_notifications_opened | INTEGER | Push alerts tapped by user | App-side only |
| Notifications and Marketing | notification_ctr | FLOAT | Push click-through rate | App-side only |
| Notifications and Marketing | email_digest_opt_in | BOOLEAN | Email notifications enabled | App-side only |
| Notifications and Marketing | silent_push_count | INTEGER | Background wake-up silent pushes | Inferred |

### 12 | Privacy and Consent
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Privacy and Consent | profile_visibility | ENUM | public, friends_only, private | App-side only |
| Privacy and Consent | location_permission_level | ENUM | always, while_using, denied | App-side only |
| Privacy and Consent | camera_mic_permission_granted | BOOLEAN | Camera and microphone OS permissions | App-side only |
| Privacy and Consent | tracking_att_consent | BOOLEAN | Cross-app tracking consent granted | App-side only |
| Privacy and Consent | data_export_requested_flag | BOOLEAN | User requested personal data archive | App-side only |

### 13 | Radio Network (Observable Probe)
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Radio Network | msisdn_hash | VARCHAR(64) | SHA-256 hashed subscriber MSISDN | Observable |
| Radio Network | imsi_hash | VARCHAR(64) | SHA-256 hashed subscriber IMSI | Observable |
| Radio Network | imei_tac | VARCHAR(16) | 8-digit handset TAC | Observable |
| Radio Network | access_tech | ENUM | 4G_LTE, 5G_NSA, 3G, WiFi | Observable |
| Radio Network | eci | BIGINT | Serving LTE E-UTRAN Cell Identity | Observable |
| Radio Network | tracking_area_code | INTEGER | Serving Tracking Area Code | Observable |
| Radio Network | rsrp_dbm | FLOAT | Reference Signal Received Power (dBm) | Observable |
| Radio Network | rsrq_db | FLOAT | Reference Signal Received Quality (dB) | Observable |
| Radio Network | sinr_db | FLOAT | Signal-to-Interference-plus-Noise Ratio | Observable |
| Radio Network | cqi | FLOAT | Channel Quality Indicator (1-15) | Observable |
| Radio Network | nr_5g_active_flag | BOOLEAN | 5G NSA secondary leg active | Observable |

### 14 | WiFi and Broadband
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| WiFi and Broadband | network_interface | ENUM | cellular, wifi, dual | Observable |
| WiFi and Broadband | wifi_band | ENUM | 2.4GHz, 5GHz, none | App-side only |
| WiFi and Broadband | wifi_rssi_dbm | FLOAT | Wi-Fi signal strength | App-side only |
| WiFi and Broadband | isp_asn | VARCHAR(32) | Broadband/mobile carrier ASN | Observable |
| WiFi and Broadband | hsbb_offload_flag | BOOLEAN | Session carried over fixed HSBB Wi-Fi | Inferred |

### 15 | Speed and QoE
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Speed and QoE | throughput_dl_kbps | INTEGER | Observed downlink throughput | Observable |
| Speed and QoE | throughput_ul_kbps | INTEGER | Observed uplink throughput | Observable |
| Speed and QoE | dns_latency_ms | INTEGER | DNS resolution latency | Observable |
| Speed and QoE | tcp_handshake_ms | INTEGER | TCP/QUIC handshake setup time | Observable |
| Speed and QoE | ttfb_ms | INTEGER | Time to first byte | Observable |
| Speed and QoE | video_startup_delay_ms | INTEGER | Reel/video playback startup delay | Inferred |
| Speed and QoE | rebuffer_count | INTEGER | Video stalls during session | Inferred |
| Speed and QoE | media_load_failure_count | INTEGER | Failed image/video CDN loads | Inferred |
| Speed and QoE | qoe_mos_score | FLOAT | Estimated user QoE score (1.0-5.0) | Inferred |

### 16 | Subscriber, Traffic and Roaming (xDR)
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Traffic and Flow | sni_domain | VARCHAR(120) | Observed TLS SNI domain | Observable |
| Traffic and Flow | protocol | ENUM | QUIC_HTTP3, HTTPS_TCP, MQTT | Observable |
| Traffic and Flow | bytes_dl | BIGINT | Downlink bytes consumed in session | Observable |
| Traffic and Flow | bytes_ul | BIGINT | Uplink bytes sent in session | Observable |
| Traffic and Flow | packets_dl | BIGINT | Downlink packets | Observable |
| Traffic and Flow | packets_ul | BIGINT | Uplink packets | Observable |
| Traffic and Flow | retrans_pct | FLOAT | TCP retransmission percentage | Observable |
| Traffic and Flow | roaming_flag | BOOLEAN | Subscriber roaming outside home PLMN | Observable |
| Traffic and Flow | province | VARCHAR(64) | Angola province (Luanda, Benguela, etc.) | Observable |
| Traffic and Flow | data_pack_bundle_name | VARCHAR(64) | Active social data pack if any | Observable |

### 17 | Support, Errors and Anomaly & Fraud
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Support and Errors | app_crash_count | INTEGER | Fatal app crashes in session | App-side only |
| Support and Errors | api_error_count | INTEGER | Graph/feed API 5xx/timeout errors | App-side only |
| Anomaly and Fraud | anomaly_score | FLOAT | Composite unsupervised anomaly score (0-1) | Inferred |
| Anomaly and Fraud | concurrent_streams_diff_locations | BOOLEAN | Simultaneous active sessions in distant locations | App-side only |
| Anomaly and Fraud | impossible_travel_flag | BOOLEAN | Physical velocity exceeds travel threshold | Observable |
| Anomaly and Fraud | geo_ip_vs_sim_country_mismatch | BOOLEAN | IP geolocation differs from SIM country | Observable |
| Anomaly and Fraud | vpn_proxy_detected | BOOLEAN | VPN, Tor, or datacenter proxy detected | Observable |
| Anomaly and Fraud | device_change_after_sim_swap | BOOLEAN | New device IMEI seen shortly after SIM swap | Observable |
| Anomaly and Fraud | bot_activity_flag | BOOLEAN | Automated scraping/like-farm behavior detected | App-side only |
| Anomaly and Fraud | account_takeover_risk_flag | BOOLEAN | High risk of compromised credentials | App-side only |
| Anomaly and Fraud | spam_report_count_30d | INTEGER | Spam/abuse reports received | App-side only |
