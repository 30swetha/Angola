# Gaming User Data Field Catalog — Free Fire & Candy Crush Saga

Modelled schema matching the structure, depth, and probe-visibility taxonomy of the uploaded Excel catalogs (`Observable`, `Inferred`, `App-side only`).
Applies to:
- **Free Fire** (`app_free_fire` — Battle Royale)
- **Candy Crush Saga** (`app_candy_crush` — Casual Puzzle)

---

## Common Schema Structure
Columns: `Category | Field Name | Data Type | Description | Probe Visibility`

### 01 | Account and Profile
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Account and Profile | player_id | VARCHAR(64) | Unique internal game player identifier | App-side only |
| Account and Profile | gamer_tag | VARCHAR(64) | Public in-game nickname/handle | App-side only |
| Account and Profile | account_created_at | TIMESTAMP | Account registration timestamp (UTC) | App-side only |
| Account and Profile | account_age_days | INTEGER | Days since player account creation | App-side only |
| Account and Profile | account_level | INTEGER | Overall player XP/account level | App-side only |
| Account and Profile | vip_pass_active | BOOLEAN | Active battle pass / royal pass / VIP status | App-side only |
| Account and Profile | guild_or_team_id | VARCHAR(64) | Clan, guild, or puzzle team identifier | App-side only |
| Account and Profile | friend_list_count | INTEGER | In-game friends count | App-side only |
| Account and Profile | region_server | VARCHAR(32) | Game server region (Africa-South / Europe) | Inferred |
| Account and Profile | country_code | CHAR(2) | Player country code (AO) | App-side only |
| Account and Profile | preferred_language | VARCHAR(10) | Game client language (pt, en) | App-side only |
| Account and Profile | account_status | ENUM | active, muted, temp_banned, perm_banned | App-side only |

### 02 | Authentication and Security
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Authentication and Security | login_provider | ENUM | guest, google_play, facebook, apple_id, vk | App-side only |
| Authentication and Security | guest_account_flag | BOOLEAN | Playing on unlinked guest profile | App-side only |
| Authentication and Security | two_factor_enabled | BOOLEAN | Account linking / 2FA enabled | App-side only |
| Authentication and Security | last_login_at | TIMESTAMP | Last game login timestamp | App-side only |
| Authentication and Security | failed_auth_count_24h | INTEGER | Failed login attempts in 24 hours | App-side only |
| Authentication and Security | active_devices_count | INTEGER | Distinct devices logged in last 30d | App-side only |
| Authentication and Security | account_bind_phone_flag | BOOLEAN | Phone number bound to player account | App-side only |

### 03 | Device and App Install
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Device and App Install | device_id | VARCHAR(64) | Hashed device fingerprint | App-side only |
| Device and App Install | device_make | VARCHAR(50) | Handset manufacturer | Observable |
| Device and App Install | device_model | VARCHAR(80) | Handset model | Observable |
| Device and App Install | os_name | ENUM | Android, iOS | Observable |
| Device and App Install | os_version | VARCHAR(20) | OS version string | App-side only |
| Device and App Install | game_version | VARCHAR(32) | Game client patch version | App-side only |
| Device and App Install | gpu_renderer | VARCHAR(64) | Mobile GPU model (Adreno, Mali, Apple) | App-side only |
| Device and App Install | graphics_quality_setting | ENUM | smooth, standard, ultra, max | App-side only |
| Device and App Install | fps_cap_setting | INTEGER | Configured FPS cap (30, 60, 90, 120) | App-side only |
| Device and App Install | battery_level_start_pct | INTEGER | Battery percentage at session start | App-side only |
| Device and App Install | battery_drain_pct | FLOAT | Battery consumed during session | App-side only |
| Device and App Install | thermal_throttling_flag | BOOLEAN | CPU/GPU thermal throttling detected | App-side only |

### 04 | Onboarding and Preferences
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Onboarding and Preferences | tutorial_completed | BOOLEAN | Core onboarding tutorial finished | App-side only |
| Onboarding and Preferences | control_layout_type | ENUM | default, custom_hud, claw | App-side only |
| Onboarding and Preferences | voice_chat_enabled | BOOLEAN | Team microphone/voice chat enabled | Inferred |
| Onboarding and Preferences | haptic_feedback_enabled | BOOLEAN | Vibration feedback setting | App-side only |
| Onboarding and Preferences | auto_download_packs_wifi_only | BOOLEAN | Resource packs restricted to Wi-Fi | App-side only |

### 05 | Sessions and App Usage
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Sessions and App Usage | session_id | VARCHAR(64) | Unique gaming session identifier | Inferred |
| Sessions and App Usage | session_start_ts | TIMESTAMP | Session start UTC timestamp | Inferred |
| Sessions and App Usage | session_end_ts | TIMESTAMP | Session end UTC timestamp | Inferred |
| Sessions and App Usage | session_duration_sec | INTEGER | Total gaming session duration | Inferred |
| Sessions and App Usage | matches_or_levels_played | INTEGER | Matches (BR) or levels (Casual) played | App-side only |
| Sessions and App Usage | daily_login_streak | INTEGER | Consecutive daily login count | App-side only |
| Sessions and App Usage | sessions_count_7d | INTEGER | Sessions in trailing 7 days | Inferred |
| Sessions and App Usage | active_days_30d | INTEGER | Active playing days in trailing 30 days | Inferred |
| Sessions and App Usage | time_of_day_bucket | ENUM | morning, afternoon, evening, night | Observable |

### 06 | Match, Level Progression and Gameplay Events
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Match and Level Progression | game_mode | ENUM | battle_royale_ranked, clash_squad, classic, saga_level, tournament, event_mode | App-side only |
| Match and Level Progression | match_or_level_id | VARCHAR(64) | Match UUID or Saga level number | App-side only |
| Match and Level Progression | current_rank_tier | VARCHAR(32) | Bronze/Silver/Gold/Platinum/Diamond/Heroic or Episode tier | App-side only |
| Match and Level Progression | rank_points_mmr | INTEGER | Skill rating / MMR points | App-side only |
| Match and Level Progression | current_saga_level | INTEGER | Highest unlocked level (casual) or season tier (BR) | App-side only |
| Match and Level Progression | match_outcome | ENUM | win_booyah, top_10, eliminated, level_cleared, level_failed, abandoned | App-side only |
| Match and Level Progression | placement_rank | INTEGER | Final placement in match (1-50) | App-side only |
| Match and Level Progression | kills_or_score | INTEGER | Eliminations (BR) or level score (Casual) | App-side only |
| Match and Level Progression | assists_or_combos | INTEGER | Assists (BR) or special candy combos (Casual) | App-side only |
| Match and Level Progression | damage_dealt | INTEGER | Total damage dealt in match | App-side only |
| Match and Level Progression | survival_or_play_sec | INTEGER | Active match/level play seconds | App-side only |
| Match and Level Progression | boosters_or_abilities_used | INTEGER | Power-ups, medkits, or boosters consumed | App-side only |
| Match and Level Progression | lives_remaining | INTEGER | Remaining lives/hearts after session | App-side only |
| Match and Level Progression | squad_size | INTEGER | 1=solo, 2=duo, 4=squad | App-side only |
| Match and Level Progression | matchmaking_wait_ms | INTEGER | Queue wait time before match start | Inferred |
| Match and Level Progression | disconnect_mid_match_flag | BOOLEAN | Player dropped mid-match due to network | Inferred |
| Match and Level Progression | reconnect_success_flag | BOOLEAN | Player reconnected after drop | Inferred |

### 07 | In-Game Economy and Purchases (IAP)
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| In-Game Economy and IAP | iap_transaction_id | VARCHAR(64) | In-app purchase transaction reference | App-side only |
| In-Game Economy and IAP | hard_currency_balance | INTEGER | Diamonds / Gold Bars balance | App-side only |
| In-Game Economy and IAP | soft_currency_balance | INTEGER | Coins / Gold balance | App-side only |
| In-Game Economy and IAP | iap_purchase_count_session | INTEGER | Purchases completed in session | App-side only |
| In-Game Economy and IAP | iap_spend_kz_session | DECIMAL(12,2) | Amount spent in session (Angola Kwanzas) | App-side only |
| In-Game Economy and IAP | iap_spend_kz_30d | DECIMAL(12,2) | Trailing 30-day IAP spend (Kz) | App-side only |
| In-Game Economy and IAP | payment_method | ENUM | carrier_billing_unitel, google_play, apple_pay, unitel_money, voucher | Inferred |
| In-Game Economy and IAP | item_purchased_category | ENUM | battle_pass, skin_bundle, diamonds_pack, extra_lives, booster_bundle, none | App-side only |
| In-Game Economy and IAP | payer_tier | ENUM | non_payer, minnow, dolphin, whale | App-side only |
| In-Game Economy and IAP | first_purchase_days_after_install | INTEGER | Days from install to first IAP | App-side only |
| In-Game Economy and IAP | refund_or_chargeback_count | INTEGER | Historical disputed IAPs | App-side only |

### 08 | Social, Voice and Clans
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Social and Clans | team_voice_minutes | FLOAT | Squad voice comms duration | Inferred |
| Social and Clans | lives_sent_to_friends | INTEGER | Social gifts/lives sent | App-side only |
| Social and Clans | clan_war_participation_flag | BOOLEAN | Participated in clan/guild event | App-side only |
| Social and Clans | emote_or_chat_messages_sent | INTEGER | In-game quick-chat/lobby messages | App-side only |
| Social and Clans | player_reports_submitted | INTEGER | Reports filed against other players | App-side only |

### 09 | Advertising and Rewarded Video
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Advertising | rewarded_ads_watched | INTEGER | Opt-in rewarded video ads watched | Inferred |
| Advertising | interstitial_ads_shown | INTEGER | Interstitial ads shown between levels | Inferred |
| Advertising | ad_reward_claimed_flag | BOOLEAN | Extra life/coin/crate claimed from ad | App-side only |
| Advertising | ad_network_provider | ENUM | AdMob, UnityAds, AppLovin, IronSource | Observable |

### 10 | Latency, Ping, FPS and QoE
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Latency and QoE | avg_ping_ms | FLOAT | Mean round-trip ping to game server | Observable |
| Latency and QoE | p95_ping_ms | FLOAT | 95th percentile ping latency (ms) | Observable |
| Latency and QoE | ping_jitter_ms | FLOAT | Standard deviation of game packet RTT | Observable |
| Latency and QoE | packet_loss_pct | FLOAT | UDP/TCP game packet loss percentage | Observable |
| Latency and QoE | avg_fps | FLOAT | Average rendered frames per second | App-side only |
| Latency and QoE | frame_drop_pct | FLOAT | Percentage of dropped/stuttered frames | App-side only |
| Latency and QoE | rubberbanding_events_count | INTEGER | Server state desync/lag spikes | Inferred |
| Latency and QoE | asset_patch_download_mb | FLOAT | In-game resource pack download volume | Observable |
| Latency and QoE | qoe_mos_score | FLOAT | Gaming QoE score (1.0-5.0) | Inferred |

### 11 | Radio Network and WiFi (Observable Probe)
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Radio Network | msisdn_hash | VARCHAR(64) | SHA-256 hashed subscriber MSISDN | Observable |
| Radio Network | imsi_hash | VARCHAR(64) | SHA-256 hashed subscriber IMSI | Observable |
| Radio Network | imei_tac | VARCHAR(16) | Handset 8-digit TAC | Observable |
| Radio Network | access_tech | ENUM | 4G_LTE, 5G_NSA, 3G, WiFi | Observable |
| Radio Network | eci | BIGINT | Serving LTE Cell ID | Observable |
| Radio Network | tracking_area_code | INTEGER | Tracking Area Code | Observable |
| Radio Network | rsrp_dbm | FLOAT | RSRP signal strength (dBm) | Observable |
| Radio Network | sinr_db | FLOAT | SINR signal quality (dB) | Observable |
| Radio Network | nr_5g_active_flag | BOOLEAN | 5G NSA dual connectivity active | Observable |
| WiFi and Broadband | network_interface | ENUM | cellular, wifi | Observable |
| WiFi and Broadband | wifi_rssi_dbm | FLOAT | Wi-Fi RSSI (dBm) | App-side only |
| WiFi and Broadband | hsbb_offload_flag | BOOLEAN | Connected via fixed broadband Wi-Fi | Inferred |

### 12 | Traffic, Flow (xDR) and Roaming
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Traffic and Flow | sni_domain | VARCHAR(120) | Game server or CDN hostname | Observable |
| Traffic and Flow | protocol | ENUM | UDP_CUSTOM, HTTPS_TCP, QUIC | Observable |
| Traffic and Flow | dst_port | INTEGER | Destination game port (e.g. 30000, 443) | Observable |
| Traffic and Flow | bytes_dl | BIGINT | Downlink bytes transferred | Observable |
| Traffic and Flow | bytes_ul | BIGINT | Uplink bytes transferred | Observable |
| Traffic and Flow | throughput_dl_kbps | INTEGER | Measured downlink throughput | Observable |
| Traffic and Flow | roaming_flag | BOOLEAN | Subscriber roaming flag | Observable |
| Traffic and Flow | province | VARCHAR(64) | Angola province | Observable |
| Traffic and Flow | gaming_data_bundle_active | BOOLEAN | Unitel gaming zero-rated/bundle active | Observable |

### 13 | Notifications, Privacy, Support and Anomaly & Anti-Cheat
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Notifications | push_notifications_opened | INTEGER | Event/tournament push notifications tapped | App-side only |
| Privacy and Consent | personalized_ads_consent | BOOLEAN | Personalized ads opt-in | App-side only |
| Privacy and Consent | voice_mic_permission | BOOLEAN | Microphone permission granted | App-side only |
| Support and Crashes | app_crash_count | INTEGER | Game client crashes in session | App-side only |
| Anomaly and Fraud | anomaly_score | FLOAT | Composite unsupervised anomaly score (0-1) | Inferred |
| Anomaly and Fraud | anti_cheat_flag | BOOLEAN | Aimbot/speedhack/memory-tamper alert | App-side only |
| Anomaly and Fraud | emulator_detected_flag | BOOLEAN | Running on unauthorized PC emulator | App-side only |
| Anomaly and Fraud | rooted_jailbroken_flag | BOOLEAN | Rooted/jailbroken device detected | App-side only |
| Anomaly and Fraud | concurrent_streams_diff_locations | BOOLEAN | Simultaneous login from two distant locations | App-side only |
| Anomaly and Fraud | impossible_travel_flag | BOOLEAN | Impossible geographic jump between sessions | Observable |
| Anomaly and Fraud | geo_ip_vs_sim_country_mismatch | BOOLEAN | IP country != SIM country | Observable |
| Anomaly and Fraud | vpn_proxy_detected | BOOLEAN | VPN or latency-tunnel proxy detected | Observable |
| Anomaly and Fraud | device_change_after_sim_swap | BOOLEAN | Device hardware change post SIM swap | Observable |
| Anomaly and Fraud | payment_fraud_velocity_flag | BOOLEAN | High-frequency IAP/voucher abuse flag | App-side only |
