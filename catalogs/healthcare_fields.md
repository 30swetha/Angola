# Healthcare & IoT User Data Field Catalog — FitTrack Health & FitWatch IoT

Modelled schema matching the structure, depth, and probe-visibility taxonomy of the uploaded Excel catalogs (`Observable`, `Inferred`, `App-side only`).
Applies to:
- **FitTrack Health** (`app_fittrack_health` — Mobile Health & Fitness App)
- **FitWatch IoT** (`app_fitwatch_iot` — Companion Smartwatch / Wearable IoT Telemetry Feed)

---

## Common Schema Structure
Columns: `Category | Field Name | Data Type | Description | Probe Visibility`

### 01 | Account and Profile
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Account and Profile | user_id | VARCHAR(64) | Unique health platform user ID | App-side only |
| Account and Profile | account_created_at | TIMESTAMP | Health account creation timestamp | App-side only |
| Account and Profile | account_age_days | INTEGER | Days since account signup | App-side only |
| Account and Profile | age_bracket | ENUM | 18-24, 25-34, 35-44, 45-54, 55+ | App-side only |
| Account and Profile | biological_sex | ENUM | male, female, unspecified | App-side only |
| Account and Profile | height_cm | FLOAT | User height in cm | App-side only |
| Account and Profile | weight_kg | FLOAT | Latest logged weight in kg | App-side only |
| Account and Profile | bmi_value | FLOAT | Computed Body Mass Index | App-side only |
| Account and Profile | subscription_tier | ENUM | free, plus_monthly, family_annual, corporate_wellness | App-side only |
| Account and Profile | monthly_sub_fee_kz | DECIMAL(10,2) | Subscription fee in Angola Kwanzas | App-side only |
| Account and Profile | country_code | CHAR(2) | Country code (AO) | App-side only |
| Account and Profile | preferred_units | ENUM | metric, imperial | App-side only |

### 02 | Authentication and Security
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Authentication and Security | login_method | ENUM | email_password, biometric, google_fit, apple_id, sso | App-side only |
| Authentication and Security | biometric_lock_enabled | BOOLEAN | FaceID/fingerprint lock on health app | App-side only |
| Authentication and Security | two_factor_enabled | BOOLEAN | 2FA enabled on health portal | App-side only |
| Authentication and Security | last_auth_ts | TIMESTAMP | Last authenticated session timestamp | App-side only |
| Authentication and Security | paired_wearables_count | INTEGER | Number of paired IoT/watch devices | App-side only |

### 03 | Device, Wearable Hardware and BLE Sync
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Device and Wearable | phone_device_id | VARCHAR(64) | Companion smartphone hashed ID | App-side only |
| Device and Wearable | phone_make | VARCHAR(50) | Companion phone manufacturer | Observable |
| Device and Wearable | phone_model | VARCHAR(80) | Companion phone model | Observable |
| Device and Wearable | os_name | ENUM | Android, iOS, WearOS_RTOS | Observable |
| Device and Wearable | app_version | VARCHAR(30) | FitTrack app version | App-side only |
| Device and Wearable | wearable_device_id | VARCHAR(64) | Paired smartwatch serial/MAC hash | App-side only |
| Device and Wearable | wearable_model | VARCHAR(64) | Watch model (FitWatch Pro, Lite, Band) | App-side only |
| Device and Wearable | wearable_firmware | VARCHAR(32) | Smartwatch firmware version | App-side only |
| Device and Wearable | watch_battery_pct | INTEGER | Current smartwatch battery percentage | App-side only |
| Device and Wearable | charging_state | ENUM | not_charging, charging, full | App-side only |
| Device and Wearable | ble_connection_state | ENUM | connected, syncing, disconnected, out_of_range | App-side only |
| Device and Wearable | ble_rssi_dbm | FLOAT | Bluetooth Low Energy signal strength | App-side only |
| Device and Wearable | last_sync_ts | TIMESTAMP | Timestamp of last watch-to-cloud sync | Inferred |
| Device and Wearable | sync_latency_ms | INTEGER | Cloud telemetry sync duration (ms) | Inferred |
| Device and Wearable | unsynced_backlog_records | INTEGER | Cached sensor packets awaiting upload | App-side only |
| Device and Wearable | sim_esim_enabled_flag | BOOLEAN | Watch has standalone cellular eSIM | Observable |

### 04 | Onboarding and Health Goals
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Onboarding and Health Goals | daily_step_goal | INTEGER | Target daily steps (e.g. 8000, 10000) | App-side only |
| Onboarding and Health Goals | active_minutes_goal | INTEGER | Target daily active minutes | App-side only |
| Onboarding and Health Goals | sleep_hours_goal | FLOAT | Target nightly sleep hours | App-side only |
| Onboarding and Health Goals | primary_health_goal | ENUM | weight_loss, cardio_fitness, stress_sleep, chronic_monitoring, general_wellness | App-side only |

### 05 | Heart Rate and Biometrics
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Heart Rate and Biometrics | hr_sample_ts | TIMESTAMP | Biometric sampling timestamp | App-side only |
| Heart Rate and Biometrics | resting_hr_bpm | INTEGER | Daily resting heart rate (bpm) | App-side only |
| Heart Rate and Biometrics | avg_hr_bpm | INTEGER | Session/window average heart rate | App-side only |
| Heart Rate and Biometrics | max_hr_bpm | INTEGER | Peak heart rate in window | App-side only |
| Heart Rate and Biometrics | hrv_rmssd_ms | FLOAT | Heart rate variability RMSSD (ms) | App-side only |
| Heart Rate and Biometrics | spo2_pct | FLOAT | Blood oxygen saturation percentage | App-side only |
| Heart Rate and Biometrics | skin_temp_delta_c | FLOAT | Wrist skin temperature deviation (C) | App-side only |
| Heart Rate and Biometrics | stress_index_score | INTEGER | Computed physiological stress score (0-100) | App-side only |
| Heart Rate and Biometrics | irregular_rhythm_alert_flag | BOOLEAN | Abnormal HR/AFib alert triggered | App-side only |
| Heart Rate and Biometrics | high_hr_alert_flag | BOOLEAN | Elevated resting HR alert | App-side only |

### 06 | Step Count and Daily Activity
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Step Count and Activity | steps_count_window | INTEGER | Steps recorded in telemetry window | App-side only |
| Step Count and Activity | daily_steps_total | INTEGER | Cumulative daily step count | App-side only |
| Step Count and Activity | step_goal_achieved_flag | BOOLEAN | Daily step goal met flag | App-side only |
| Step Count and Activity | distance_km | FLOAT | Estimated distance covered (km) | App-side only |
| Step Count and Activity | active_calories_kcal | FLOAT | Active energy burned (kcal) | App-side only |
| Step Count and Activity | total_calories_kcal | FLOAT | Basal + active calories burned | App-side only |
| Step Count and Activity | floors_climbed | INTEGER | Barometric elevation floors climbed | App-side only |
| Step Count and Activity | sedentary_minutes | INTEGER | Inactive/sitting minutes in day | App-side only |
| Step Count and Activity | stand_hours_count | INTEGER | Hours with >= 1 min standing/moving | App-side only |

### 07 | Sleep Tracking and Stages
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Sleep Tracking | sleep_session_id | VARCHAR(64) | Nightly sleep record ID | App-side only |
| Sleep Tracking | sleep_duration_min | INTEGER | Total sleep time in minutes | App-side only |
| Sleep Tracking | deep_sleep_min | INTEGER | Deep sleep stage minutes | App-side only |
| Sleep Tracking | rem_sleep_min | INTEGER | REM sleep stage minutes | App-side only |
| Sleep Tracking | light_sleep_min | INTEGER | Light sleep stage minutes | App-side only |
| Sleep Tracking | awake_time_min | INTEGER | Awake interruptions in bed (min) | App-side only |
| Sleep Tracking | sleep_efficiency_pct | FLOAT | Percentage of time in bed asleep | App-side only |
| Sleep Tracking | sleep_score | INTEGER | Composite sleep quality score (0-100) | App-side only |
| Sleep Tracking | bedtime_consistency_score | FLOAT | Regularity of sleep schedule (0-1) | App-side only |

### 08 | Workout Sessions and GPS Routes
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Workout Sessions | workout_id | VARCHAR(64) | Unique workout session identifier | App-side only |
| Workout Sessions | workout_type | ENUM | running, walking, cycling, gym_strength, football, swimming, yoga, none | App-side only |
| Workout Sessions | workout_start_ts | TIMESTAMP | Workout start timestamp | App-side only |
| Workout Sessions | workout_duration_min | FLOAT | Active workout duration (minutes) | App-side only |
| Workout Sessions | workout_distance_km | FLOAT | GPS-tracked workout distance | App-side only |
| Workout Sessions | avg_pace_min_per_km | FLOAT | Average pace (min/km) | App-side only |
| Workout Sessions | gps_route_points_count | INTEGER | GPS coordinates uploaded in workout | Inferred |
| Workout Sessions | vo2_max_estimate | FLOAT | Estimated cardiorespiratory VO2 max | App-side only |
| Workout Sessions | recovery_hours_recommended | INTEGER | Post-workout recovery estimate | App-side only |
| Workout Sessions | workouts_count_7d | INTEGER | Completed workouts in trailing 7 days | App-side only |

### 09 | App Sessions, Telehealth and Engagement
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Sessions and Engagement | session_id | VARCHAR(64) | Health app / IoT sync session ID | Inferred |
| Sessions and Engagement | session_start_ts | TIMESTAMP | Session start UTC timestamp | Inferred |
| Sessions and Engagement | session_end_ts | TIMESTAMP | Session end UTC timestamp | Inferred |
| Sessions and Engagement | session_duration_sec | INTEGER | App/sync session duration | Inferred |
| Sessions and Engagement | telehealth_consult_flag | BOOLEAN | Telehealth video/chat consultation used | Inferred |
| Sessions and Engagement | medication_reminder_logged | BOOLEAN | Daily medication adherence logged | App-side only |
| Sessions and Engagement | hydration_ml_logged | INTEGER | Daily water intake logged (ml) | App-side only |
| Sessions and Engagement | streak_days_active | INTEGER | Consecutive days wearing/logging | App-side only |
| Sessions and Engagement | active_days_30d | INTEGER | Active health days in trailing 30 days | Inferred |

### 10 | Network, Radio, WiFi and QoE (Observable Probe)
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Radio Network | msisdn_hash | VARCHAR(64) | SHA-256 hashed subscriber MSISDN | Observable |
| Radio Network | imsi_hash | VARCHAR(64) | SHA-256 hashed subscriber IMSI | Observable |
| Radio Network | imei_tac | VARCHAR(16) | Phone/watch 8-digit TAC | Observable |
| Radio Network | access_tech | ENUM | 4G_LTE, 5G_NSA, LTE_M_NB_IoT, WiFi | Observable |
| Radio Network | eci | BIGINT | Serving cell ID | Observable |
| Radio Network | tracking_area_code | INTEGER | Serving Tracking Area Code | Observable |
| Radio Network | rsrp_dbm | FLOAT | Radio signal strength (dBm) | Observable |
| Radio Network | sinr_db | FLOAT | Signal quality SINR (dB) | Observable |
| WiFi and Broadband | network_interface | ENUM | cellular, wifi, ble_tethered | Observable |
| WiFi and Broadband | hsbb_offload_flag | BOOLEAN | Synced over home broadband Wi-Fi | Inferred |
| Speed and QoE | throughput_dl_kbps | INTEGER | Measured downlink throughput | Observable |
| Speed and QoE | throughput_ul_kbps | INTEGER | Telemetry upload throughput | Observable |
| Speed and QoE | dns_latency_ms | INTEGER | DNS resolution latency | Observable |
| Speed and QoE | ttfb_ms | INTEGER | API server response TTFB | Observable |
| Traffic and Flow | sni_domain | VARCHAR(120) | Health cloud API endpoint SNI | Observable |
| Traffic and Flow | bytes_dl | BIGINT | Downlink bytes transferred | Observable |
| Traffic and Flow | bytes_ul | BIGINT | Uplink telemetry bytes transferred | Observable |
| Traffic and Flow | retrans_pct | FLOAT | TCP retransmission rate | Observable |
| Roaming and Mobility | roaming_flag | BOOLEAN | Roaming indicator | Observable |
| Roaming and Mobility | province | VARCHAR(64) | Angola province | Observable |

### 11 | Notifications, Privacy, Support and Anomaly & Fraud
| Category | Field Name | Data Type | Description | Probe Visibility |
|---|---|---|---|---|
| Notifications | health_nudge_sent_count | INTEGER | Move/sleep/sync reminders sent | App-side only |
| Notifications | health_nudge_opened_count | INTEGER | Reminders acted on | App-side only |
| Privacy and Consent | health_data_sharing_consent | BOOLEAN | Consent for insurance/wellness sharing | App-side only |
| Privacy and Consent | gps_background_consent | BOOLEAN | Background workout GPS consent | App-side only |
| Support and Errors | ble_sync_failure_count | INTEGER | Failed Bluetooth/cloud sync attempts | App-side only |
| Support and Errors | sensor_contact_lost_flag | BOOLEAN | Watch off-wrist / poor optical HR lock | App-side only |
| Anomaly and Fraud | anomaly_score | FLOAT | Composite unsupervised anomaly score (0-1) | Inferred |
| Anomaly and Fraud | impossible_step_velocity_flag | BOOLEAN | Step count / pace physically impossible (shaker/spoof) | App-side only |
| Anomaly and Fraud | gps_spoofing_detected | BOOLEAN | Mock GPS location detected during workout | App-side only |
| Anomaly and Fraud | concurrent_streams_diff_locations | BOOLEAN | Simultaneous app & IoT telemetry in distant cities | App-side only |
| Anomaly and Fraud | impossible_travel_flag | BOOLEAN | Impossible geographic jump | Observable |
| Anomaly and Fraud | geo_ip_vs_sim_country_mismatch | BOOLEAN | IP country differs from SIM country | Observable |
| Anomaly and Fraud | vpn_proxy_detected | BOOLEAN | VPN/proxy active during sync | Observable |
| Anomaly and Fraud | device_change_after_sim_swap | BOOLEAN | Phone swap shortly after SIM swap | Observable |
