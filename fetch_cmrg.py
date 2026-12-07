#!/usr/bin/env python3
"""Direct Google Drive downloader using individual file IDs.
Skips video.webm — only downloads landmarks.json, imu_data.jsonl, metadata.json.
Run: python3 fetch_cmrg.py
"""
import os, requests, sys
from pathlib import Path

OUT = Path("new_sessions_cmrg")

# (local_path, file_id)  — videos omitted
FILES = [
    # JOSEPH_S_795
    ("JOSEPH_S_795/Half_Waist_Wheel_Pose_STA-04-II/imu_data.jsonl",  "1gPUhiP-_LmhnyGZJ5jiNFWlI7VfLtf4a"),
    ("JOSEPH_S_795/Half_Waist_Wheel_Pose_STA-04-II/landmarks.json",  "1__GwwA94xEvNK8A5zzjqauWHqPCBZuP2"),
    ("JOSEPH_S_795/Half_Waist_Wheel_Pose_STA-04-II/metadata.json",   "1Hny6DtcgtTSsCQ_XFjUXMGWlK9VRPuK2"),
    ("JOSEPH_S_795/Half_Wheel_Pose_STA-04-I/imu_data.jsonl",         "1uyipa_aSwm0xppKbWjtcnfnPgi0C5vKs"),
    ("JOSEPH_S_795/Half_Wheel_Pose_STA-04-I/landmarks.json",         "1dKet-nyhDadBfa19hpvYKJPKZjh5EHFL"),
    ("JOSEPH_S_795/Half_Wheel_Pose_STA-04-I/metadata.json",          "1Po8LUq7tv8NXVdJDUHfZi-1hJkl7u4qN"),
    ("JOSEPH_S_795/Hand-to-Foot_Pose_STA-03/imu_data.jsonl",         "1Xw70wcFCczL9d9bXwNhjIpWFtbJAIzcg"),
    ("JOSEPH_S_795/Hand-to-Foot_Pose_STA-03/landmarks.json",         "10M3-8F_blBfTNgtFPYS1A8ucbH_63fjq"),
    ("JOSEPH_S_795/Hand-to-Foot_Pose_STA-03/metadata.json",          "1lgHjUXmSJjmL3OY3O80NNcS5Z4NNpueO"),
    ("JOSEPH_S_795/Mountain_Pose_STA-01/imu_data.jsonl",             "15GzA5KjrkDiTJNTOlfauqiHkpPEJA71M"),
    ("JOSEPH_S_795/Mountain_Pose_STA-01/landmarks.json",             "14GxpzJd1VOWifk6wzvUHZCYARW9zMZfd"),
    ("JOSEPH_S_795/Mountain_Pose_STA-01/metadata.json",              "1TRfv1Bhn9NgH-MYA6zeawCXef61crIu_"),
    ("JOSEPH_S_795/Revolved_Triangle_Pose_STA-05-II/imu_data.jsonl", "1Ts4mbWlcFG2e6WZ0adElg-jwUcZ-gfIW"),
    ("JOSEPH_S_795/Revolved_Triangle_Pose_STA-05-II/landmarks.json", "1uR4ANE5hsU8dI8R2dR78KvYnGvsH2qFh"),
    ("JOSEPH_S_795/Revolved_Triangle_Pose_STA-05-II/metadata.json",  "1G549fmFQKUQOenrnZiwa3yDLcxfjAhup"),
    ("JOSEPH_S_795/Tree_Pose_STA-02/imu_data.jsonl",                 "1M5PPkR78EyJwa0x43-zp6s3ndGG2BTmj"),
    ("JOSEPH_S_795/Tree_Pose_STA-02/landmarks.json",                 "1EvxY4EjUBame5fW2oAJDzhBDbJD8ARdO"),
    ("JOSEPH_S_795/Tree_Pose_STA-02/metadata.json",                  "1M1YPr6HJCGohMIG1sRtaZlAR1487QKx8"),
    ("JOSEPH_S_795/Triangle_Pose_STA-05-I/imu_data.jsonl",           "1nxXRNJHDMBWhbyiv5TQRSP72Oeq6_VCr"),
    ("JOSEPH_S_795/Triangle_Pose_STA-05-I/landmarks.json",           "1-BGfLJCxVgjth-5W-sPEZEYHcEcSf6Bg"),
    ("JOSEPH_S_795/Triangle_Pose_STA-05-I/metadata.json",            "1x-vjqLMfVTDBYWSDaTEqLOmenNbTIXpQ"),
    # KARTHIKEYAN_V_S_239
    ("KARTHIKEYAN_V_S_239/Half_Waist_Wheel_Pose_STA-04-II/imu_data.jsonl",  "1usqzvjKrPAuYIdbdWeosP8NnL6_xQu6i"),
    ("KARTHIKEYAN_V_S_239/Half_Waist_Wheel_Pose_STA-04-II/landmarks.json",  "11sSE_WnzFEiUYDAx5jz6mW47R6sUdlGY"),
    ("KARTHIKEYAN_V_S_239/Half_Waist_Wheel_Pose_STA-04-II/metadata.json",   "1QFK1pN1LjNCftYSvbM8SULsNqcahW74B"),
    ("KARTHIKEYAN_V_S_239/Half_Wheel_Pose_STA-04-I/imu_data.jsonl",         "1o2xuSwv8g0v1ZMCSZb8pDTPZwj5g5p1Q"),
    ("KARTHIKEYAN_V_S_239/Half_Wheel_Pose_STA-04-I/landmarks.json",         "1e4Ko4j3ySUcneauCnSQmFybce-hd00Jj"),
    ("KARTHIKEYAN_V_S_239/Half_Wheel_Pose_STA-04-I/metadata.json",          "1U47MirdhI-gIZ6hwnD35L6E_I3c5Afoz"),
    ("KARTHIKEYAN_V_S_239/Hand-to-Foot_Pose_STA-03/imu_data.jsonl",         "1DVJahss9xl6ELDXuY2yJbmmEC67e2yET"),
    ("KARTHIKEYAN_V_S_239/Hand-to-Foot_Pose_STA-03/landmarks.json",         "1boeOblUCT9G3yijQcJoj8Q5SRGNjyJ-Z"),
    ("KARTHIKEYAN_V_S_239/Hand-to-Foot_Pose_STA-03/metadata.json",          "1ThVWAdgpqTQkkLbB1AfXxFBtRH0TwK01"),
    ("KARTHIKEYAN_V_S_239/Mountain_Pose_STA-01/imu_data.jsonl",             "1Ob_hjx66EYAOFnkvnqHMcE6HLtm5sIbX"),
    ("KARTHIKEYAN_V_S_239/Mountain_Pose_STA-01/landmarks.json",             "1YrmQgBWMXAM_ck7bcyBcuUly0Hr111R2"),
    ("KARTHIKEYAN_V_S_239/Mountain_Pose_STA-01/metadata.json",              "1TstmCDm5l9O1aT0C6CAMmexM95S846Su"),
    ("KARTHIKEYAN_V_S_239/Revolved_Triangle_Pose_STA-05-II/imu_data.jsonl", "1Z-NreNGofLQF6cWlQMo-re5spzrONa4_"),
    ("KARTHIKEYAN_V_S_239/Revolved_Triangle_Pose_STA-05-II/landmarks.json", "1Q3FKZ2-RgKGdx0u8RMmOKWqdThW3MizH"),
    ("KARTHIKEYAN_V_S_239/Revolved_Triangle_Pose_STA-05-II/metadata.json",  "1DbAk0tAbKXQ_DPH_SSMYg5AXEfznIdRo"),
    ("KARTHIKEYAN_V_S_239/Tree_Pose_STA-02/imu_data.jsonl",                 "1Q4c9x8Wz59LLBalD6bJmtmwAHta4g-tH"),
    ("KARTHIKEYAN_V_S_239/Tree_Pose_STA-02/landmarks.json",                 "1VrIJcz9ZGL4QJ52IYph-7bU4DWndu00Z"),
    ("KARTHIKEYAN_V_S_239/Tree_Pose_STA-02/metadata.json",                  "1DLw0PGa2Q6ztOd9kbLAc4-u3tgqb-RVs"),
    ("KARTHIKEYAN_V_S_239/Triangle_Pose_STA-05-I/imu_data.jsonl",           "18_XDbfgNs_d3M-x40_Mu13RG69qSiko4"),
    ("KARTHIKEYAN_V_S_239/Triangle_Pose_STA-05-I/landmarks.json",           "1AtqHAGeUpOPE0ncCQ9qKW5BzHC2QLPbe"),
    ("KARTHIKEYAN_V_S_239/Triangle_Pose_STA-05-I/metadata.json",            "1WINK2in1gZZlKn8-Iyf1e6di4V63AXIK"),
    # RAJALAKSHMI_689 session A
    ("RAJALAKSHMI_689_A/Half_Waist_Wheel_Pose_STA-04-II/imu_data.jsonl",  "1bEVWsooEJ9T2r7PRWDgQ5wf_zStGXn1n"),
    ("RAJALAKSHMI_689_A/Half_Waist_Wheel_Pose_STA-04-II/landmarks.json",  "17PsLdykJxo87heWnHz_MwMrxwV2ApV0u"),
    ("RAJALAKSHMI_689_A/Half_Waist_Wheel_Pose_STA-04-II/metadata.json",   "1VTIpIzjDNoC-Dt6VTYg9q0sSWbJ2F-e7"),
    ("RAJALAKSHMI_689_A/Half_Wheel_Pose_STA-04-I/imu_data.jsonl",         "1mLs9dbO80QpUqXJaFCftdjJAOQv8SxKR"),
    ("RAJALAKSHMI_689_A/Half_Wheel_Pose_STA-04-I/landmarks.json",         "1pXtWH9ofWUeDqKG1GKJPVvvWJ_s8wIj3"),
    ("RAJALAKSHMI_689_A/Half_Wheel_Pose_STA-04-I/metadata.json",          "1ydTLWuQgmT282ky5zTAC0lRF2pzSaBiO"),
    ("RAJALAKSHMI_689_A/Hand-to-Foot_Pose_STA-03/imu_data.jsonl",         "1Y47tBqH7AxuhVQipaWeDv1QsxM42ekJK"),
    ("RAJALAKSHMI_689_A/Hand-to-Foot_Pose_STA-03/landmarks.json",         "1DlCOnOkJNyG6_zKgiMw_KVd5JLU5cT2G"),
    ("RAJALAKSHMI_689_A/Hand-to-Foot_Pose_STA-03/metadata.json",          "1XF3jtqGQ34XHpJzsIrKq1Q4bpHL9D_oe"),
    ("RAJALAKSHMI_689_A/Mountain_Pose_STA-01/imu_data.jsonl",             "1SZ25jMXVUV-CClfia3sbXQdYj-ZHJW6E"),
    ("RAJALAKSHMI_689_A/Mountain_Pose_STA-01/landmarks.json",             "17UQofuAH0j6HoVNoUrjKKjW08FUBmwIv"),
    ("RAJALAKSHMI_689_A/Mountain_Pose_STA-01/metadata.json",              "1P_hfvzl3bK2NEgXy2u-bIa0o5So-LG6R"),
    # RAJALAKSHMI_689 session B
    ("RAJALAKSHMI_689_B/Half_Waist_Wheel_Pose_STA-04-II/imu_data.jsonl",  "1kRFC8IugdBoKwDYHeRN8BmKmPKQUltEl"),
    ("RAJALAKSHMI_689_B/Half_Waist_Wheel_Pose_STA-04-II/landmarks.json",  "179pq_YUtiIHYVc5MJPyikRUKtlH1u9Oq"),
    ("RAJALAKSHMI_689_B/Half_Waist_Wheel_Pose_STA-04-II/metadata.json",   "13xGYW6GqtHCjP9RPrQ-2YK0Nw4uEcnXx"),
    ("RAJALAKSHMI_689_B/Half_Wheel_Pose_STA-04-I/imu_data.jsonl",         "1N8OEdauz7N-TbQePReW6OGXij4i6oMmt"),
    ("RAJALAKSHMI_689_B/Half_Wheel_Pose_STA-04-I/landmarks.json",         "19U9ltOV9D5ZTtyGxHsbfXgZuiJMwUqu-"),
    ("RAJALAKSHMI_689_B/Half_Wheel_Pose_STA-04-I/metadata.json",          "1LuCkVADFc_OeKKq3gZh6APSrX0ParVw1"),
    ("RAJALAKSHMI_689_B/Hand-to-Foot_Pose_STA-03/imu_data.jsonl",         "158P3V9cWi6oLIrsFfyH8KRG54cgA_J1Q"),
    ("RAJALAKSHMI_689_B/Hand-to-Foot_Pose_STA-03/landmarks.json",         "10i9JskH0fP44FplSQactskcsKDfgJCP6"),
    ("RAJALAKSHMI_689_B/Hand-to-Foot_Pose_STA-03/metadata.json",          "1goTBkjaFsOHY04rf90wLhRUXaN8_2PED"),
    ("RAJALAKSHMI_689_B/Mountain_Pose_STA-01/imu_data.jsonl",             "1RdRfnweWtfNeRQ_Mi0fUY1ev2j0u9Kgz"),
    ("RAJALAKSHMI_689_B/Mountain_Pose_STA-01/landmarks.json",             "1hCtXbDzCu7B9TMH6ZRncQyKger0IXh4p"),
    ("RAJALAKSHMI_689_B/Mountain_Pose_STA-01/metadata.json",              "1n3zoGkmacrsq5pEqZES3jFnbhCc3Wg04"),
    ("RAJALAKSHMI_689_B/Revolved_Triangle_Pose_STA-05-II/imu_data.jsonl", "1ap2_730PhanV1NTn6bCrfxNT6allIZXz"),
    ("RAJALAKSHMI_689_B/Revolved_Triangle_Pose_STA-05-II/landmarks.json", "1kjW0t_k4h5xB5TEOdaQ0QEXKTEW0F_EW"),
    ("RAJALAKSHMI_689_B/Revolved_Triangle_Pose_STA-05-II/metadata.json",  "1ZXdIeqYL2x_x1isXSHcZAmsU-Gz-_gvg"),
    ("RAJALAKSHMI_689_B/Tree_Pose_STA-02/imu_data.jsonl",                 "18gpIjphhfZumtYEPbFGDwrxIHufoDzk_"),
    ("RAJALAKSHMI_689_B/Tree_Pose_STA-02/landmarks.json",                 "1NRnaxhSTtKI3oR4oskxCDbu804AYK5ej"),
    ("RAJALAKSHMI_689_B/Tree_Pose_STA-02/metadata.json",                  "1mHdqWmApJ7mNH-L_ELE7BvnbJn-C_PKa"),
    ("RAJALAKSHMI_689_B/Triangle_Pose_STA-05-I/imu_data.jsonl",           "18ACIYZ0zDgAdvtDBVvA8BwI1zRNV-a4m"),
    ("RAJALAKSHMI_689_B/Triangle_Pose_STA-05-I/landmarks.json",           "1mutcNim4JbUjkzW5noNi1bFaQ9HVYPAA"),
    ("RAJALAKSHMI_689_B/Triangle_Pose_STA-05-I/metadata.json",            "1X5YTYbeTXq-T6nd6L08x7tXte0ZAu2be"),
    # RAJALAKSHMI_689 session C (extra poses)
    ("RAJALAKSHMI_689_C/Revolved_Triangle_Pose_STA-05-II/imu_data.jsonl", "1k085xtk2JMQnvxPobrTeYS2FQjtorNQC"),
    ("RAJALAKSHMI_689_C/Revolved_Triangle_Pose_STA-05-II/landmarks.json", "1JsAhPka6xDv1-Gppwn0-nyZ1oenvttkr"),
    ("RAJALAKSHMI_689_C/Revolved_Triangle_Pose_STA-05-II/metadata.json",  "1owccATO1Xvh6cMt3F5AUifsPQG4yhWDj"),
    ("RAJALAKSHMI_689_C/Tree_Pose_STA-02/imu_data.jsonl",                 "1yEYE5UaW_-KZkMe-_3GN7z7-_XIBJW96"),
    ("RAJALAKSHMI_689_C/Tree_Pose_STA-02/landmarks.json",                 "1ZVPZi5baiWq1qNZq6tOGVedr0gOQSLMK"),
    ("RAJALAKSHMI_689_C/Tree_Pose_STA-02/metadata.json",                  "13z6uPuxnzW0DsDJRve6CyqHueFsz-5JD"),
    ("RAJALAKSHMI_689_C/Triangle_Pose_STA-05-I/imu_data.jsonl",           "1FyeTpoqEHSg5TlQatdGmwwbuXd4igQtu"),
    ("RAJALAKSHMI_689_C/Triangle_Pose_STA-05-I/landmarks.json",           "1FrHynPX14L7riVdGPiYYaBkyIrd_7InQ"),
    ("RAJALAKSHMI_689_C/Triangle_Pose_STA-05-I/metadata.json",            "1HcQ-bSHsMEauYnsHnKL7w1GGmrcICq38"),
    # SANGEETHA_S_352
    ("SANGEETHA_S_352/Half_Waist_Wheel_Pose_STA-04-II/imu_data.jsonl",  "1KR027OVZcLwoi_P6N417lPmUm3myeVGF"),
    ("SANGEETHA_S_352/Half_Waist_Wheel_Pose_STA-04-II/landmarks.json",  "1Sw5BPQHRaTyvOIPGwcwb8xcBT5i214Fy"),
    ("SANGEETHA_S_352/Half_Waist_Wheel_Pose_STA-04-II/metadata.json",   "1UfYh226TWduCWG7GpastvJQdwNy2yUn9"),
    ("SANGEETHA_S_352/Half_Wheel_Pose_STA-04-I/imu_data.jsonl",         "1nzkjw9jod65Uxebhhh8UK1WolSM54ahm"),
    ("SANGEETHA_S_352/Half_Wheel_Pose_STA-04-I/landmarks.json",         "1e4h-lPmzIdSVaYUDYRzgILkdBVHy9o7v"),
    ("SANGEETHA_S_352/Half_Wheel_Pose_STA-04-I/metadata.json",          "1UskZPEfs6p8nZ_yy6M6DdgZ_MnM2ErZj"),
    ("SANGEETHA_S_352/Hand-to-Foot_Pose_STA-03/imu_data.jsonl",         "1wp2dY3emzsaJUczig0NaiO9dK00MoX0o"),
    ("SANGEETHA_S_352/Hand-to-Foot_Pose_STA-03/landmarks.json",         "1wUtVtTgjmItAKynvXq8YnmttCOgjKTtr"),
    ("SANGEETHA_S_352/Hand-to-Foot_Pose_STA-03/metadata.json",          "1j3C3LxqJYIGJ_7kCiuQIeLBED3avhFI8"),
    ("SANGEETHA_S_352/Mountain_Pose_STA-01/imu_data.jsonl",             "1crmKwlOzJ0vfhp-QoWie1dUkmRPBRO53"),
    ("SANGEETHA_S_352/Mountain_Pose_STA-01/landmarks.json",             "1lMuf-r7wPO5ypIF22e79Z-rhuo2HUIdY"),
    ("SANGEETHA_S_352/Mountain_Pose_STA-01/metadata.json",              "1MWtwtVqVd-7dfhwmr9dMDvWWxJs4qJdF"),
    ("SANGEETHA_S_352/Revolved_Triangle_Pose_STA-05-II/imu_data.jsonl", "1UoaqBBA6N4zvuqqVPtitNKETM0JZKH6U"),
    ("SANGEETHA_S_352/Revolved_Triangle_Pose_STA-05-II/landmarks.json", "1a-cPcDJwCZ3H7DsHOZWXgnEgAZ2Bfhu-"),
    ("SANGEETHA_S_352/Revolved_Triangle_Pose_STA-05-II/metadata.json",  "1vjtkMbIfi-svVTs3ta868h9XF1cwuM9b"),
    ("SANGEETHA_S_352/Tree_Pose_STA-02/imu_data.jsonl",                 "1tPEOpXXmYibWD4l6zdAWo6mbE40E7oz0"),
    ("SANGEETHA_S_352/Tree_Pose_STA-02/landmarks.json",                 "13klp_6qyU7qVAkjJO4aoBQocViJl3Lvg"),
    ("SANGEETHA_S_352/Tree_Pose_STA-02/metadata.json",                  "1OKM6o-J5Orh-vYmgivq7mX020DLlONxn"),
    ("SANGEETHA_S_352/Triangle_Pose_STA-05-I/imu_data.jsonl",           "1S5NeFhxOFRQ4FckXFgYGjeB7aHq82N5u"),
    ("SANGEETHA_S_352/Triangle_Pose_STA-05-I/landmarks.json",           "1L8wuSGTCG1hNs_DzTroPE3eEYnky7A4G"),
    ("SANGEETHA_S_352/Triangle_Pose_STA-05-I/metadata.json",            "1nD8WeyRUcEVcU8wi15z5874Bw5F-qb1n"),
    # SEKAR_R_008
    ("SEKAR_R_008/Half_Waist_Wheel_Pose_STA-04-II/imu_data.jsonl",  "1CNDwcJrAF_yLlIgVDuDHGirt7tb_PvJP"),
    ("SEKAR_R_008/Half_Waist_Wheel_Pose_STA-04-II/landmarks.json",  "1mXO0QgE1u0_iW_vokBYZvWRCgxmGR-lj"),
    ("SEKAR_R_008/Half_Waist_Wheel_Pose_STA-04-II/metadata.json",   "1uXjE6SzIIjs-_WmgssTAGRZ53BPY0RuD"),
    ("SEKAR_R_008/Half_Wheel_Pose_STA-04-I/imu_data.jsonl",         "1Q7QbW-e2NPbpMYozVJ19tjmn1a9uGg5N"),
    ("SEKAR_R_008/Half_Wheel_Pose_STA-04-I/landmarks.json",         "1W-62t69c1AF2jh1WjwDHfH-7bPaazIEA"),
    ("SEKAR_R_008/Half_Wheel_Pose_STA-04-I/metadata.json",          "1M4eUhuxV2m5vic9qLAZFo_5GczjPmMBt"),
    ("SEKAR_R_008/Hand-to-Foot_Pose_STA-03/imu_data.jsonl",         "1L2Ssn8PQZZd7W8BG97KmR_duDrNhYln1"),
    ("SEKAR_R_008/Hand-to-Foot_Pose_STA-03/landmarks.json",         "1tRvdmpcqNNpjydIqicFNOC0m3fDtDOIL"),
    ("SEKAR_R_008/Hand-to-Foot_Pose_STA-03/metadata.json",          "1La4CKTrxL8reuOJ0lcjg0bxybVAmaqUm"),
    ("SEKAR_R_008/Mountain_Pose_STA-01/imu_data.jsonl",             "1XpM3SHtA-xZ09kPE9ECu36SQrPgeIWSZ"),
    ("SEKAR_R_008/Mountain_Pose_STA-01/landmarks.json",             "1MyW8n6OUjaN2943Exd6kOsYNHq_tV9rQ"),
    ("SEKAR_R_008/Mountain_Pose_STA-01/metadata.json",              "1jPYd4jun2bywT9t_G8tCB7kiMH2b9K9X"),
    ("SEKAR_R_008/Revolved_Triangle_Pose_STA-05-II/imu_data.jsonl", "1b1ozb3aC_1BBfv-R-61TSCL3lzU4MSdA"),
    ("SEKAR_R_008/Revolved_Triangle_Pose_STA-05-II/landmarks.json", "11DMkKgXFXa5IQN6t1TY3-oIqmLrm6BRn"),
    ("SEKAR_R_008/Revolved_Triangle_Pose_STA-05-II/metadata.json",  "12CHMp19ZLmeT2r-kV6KTe_sERTVXGSSf"),
    ("SEKAR_R_008/Tree_Pose_STA-02/imu_data.jsonl",                 "1IlJYpob3Xb5dE5sZX4JCRra83962Ypt0"),
    ("SEKAR_R_008/Tree_Pose_STA-02/landmarks.json",                 "19uRFw2WPe1bdoKoWXzEAQuv3_DPaOGp5"),
    ("SEKAR_R_008/Tree_Pose_STA-02/metadata.json",                  "1YLkgIn8CoShvVKTQNQ7sMb_aXNk9hYbR"),
    ("SEKAR_R_008/Triangle_Pose_STA-05-I/imu_data.jsonl",           "1MeDfgS9lEjsMGWRKyu8ZLAELSoH3Vf17"),
    ("SEKAR_R_008/Triangle_Pose_STA-05-I/landmarks.json",           "1ILre5IiI4SLrAHqqSyclH_a-qZz90Y-_"),
    ("SEKAR_R_008/Triangle_Pose_STA-05-I/metadata.json",            "184y7KeRwXqB74yQylP2Q34ZaaJjs89-g"),
    # SOFIA_NA_021
    ("SOFIA_NA_021/Half_Waist_Wheel_Pose_STA-04-II/imu_data.jsonl",  "1YriGA2hLiRTEEABQ-Bs-d3tMgxzFPs4u"),
    ("SOFIA_NA_021/Half_Waist_Wheel_Pose_STA-04-II/landmarks.json",  "1VEgXyJT5ec5pIASnXvwVmJdVIygR17DM"),
    ("SOFIA_NA_021/Half_Waist_Wheel_Pose_STA-04-II/metadata.json",   "1ju342flqcHsAoUjTpRRc9mqCdvxewXHL"),
    ("SOFIA_NA_021/Half_Wheel_Pose_STA-04-I/imu_data.jsonl",         "1cI4joGtAet5YrNTTh2T_5Ymmrplk8cjN"),
    ("SOFIA_NA_021/Half_Wheel_Pose_STA-04-I/landmarks.json",         "1lcdzLBttimmrUumsyhGeY8JuOpiF2LjL"),
    ("SOFIA_NA_021/Half_Wheel_Pose_STA-04-I/metadata.json",          "1BtmLhyzK4uRle0SSsVw8lMu7SEvDsu4L"),
    ("SOFIA_NA_021/Hand-to-Foot_Pose_STA-03/imu_data.jsonl",         "1dx9GHETXlzUUN3pOIBDW1wbqIoHs-bxH"),
    ("SOFIA_NA_021/Hand-to-Foot_Pose_STA-03/landmarks.json",         "1If33EhEZ3C0P-URy230DmULh89k-RKzh"),
    ("SOFIA_NA_021/Hand-to-Foot_Pose_STA-03/metadata.json",          "1IE6bNVFfpbZuQMsmh9LpbjbIlmbvKm_k"),
    ("SOFIA_NA_021/Mountain_Pose_STA-01/imu_data.jsonl",             "1WMzTnzUiIgAuzXRpTHaQNgN8YmTkFH45"),
    ("SOFIA_NA_021/Mountain_Pose_STA-01/landmarks.json",             "1pzkQqv3CQ67p_lReTfiLGcRjMgvHItiC"),
    ("SOFIA_NA_021/Mountain_Pose_STA-01/metadata.json",              "1vzjPkWzBzX66qM23cz2EwHtcBmy1KWg_"),
    ("SOFIA_NA_021/Revolved_Triangle_Pose_STA-05-II/imu_data.jsonl", "1rFAVAUCzXKk9cTjN3SmYPArhO99pvXzB"),
    ("SOFIA_NA_021/Revolved_Triangle_Pose_STA-05-II/landmarks.json", "1eDF5qeKG5qbcmjmwn86j0myVtUOL6nzS"),
    ("SOFIA_NA_021/Revolved_Triangle_Pose_STA-05-II/metadata.json",  "1VGnz_bnWq3HDRLMl8_AkAQ_vd-iYmJpa"),
    ("SOFIA_NA_021/Tree_Pose_STA-02/imu_data.jsonl",                 "1PAbBMhTbNfVJY29sx91IvgXWSIrrF8Lh"),
    ("SOFIA_NA_021/Tree_Pose_STA-02/landmarks.json",                 "1bLZxu_2WHqNhSmrDBceHTmzeQk4KXXr-"),
    ("SOFIA_NA_021/Tree_Pose_STA-02/metadata.json",                  "1lr1HBAKOsoP4uXxSs0VWl9AFuGWf2iff"),
    ("SOFIA_NA_021/Triangle_Pose_STA-05-I/imu_data.jsonl",           "1laeeTqVLTg0sGDk84AWxT9F9NlPG08TD"),
    ("SOFIA_NA_021/Triangle_Pose_STA-05-I/landmarks.json",           "1n3LqDEMwZkSxvMw4yZdSaFeGkUtICTIx"),
    ("SOFIA_NA_021/Triangle_Pose_STA-05-I/metadata.json",            "18w8c0nu5nGAA6Syk28wwHoaqGbtrQSIg"),
]

def download_file(file_id, dest):
    url = f"https://drive.google.com/uc?export=download&id={file_id}"
    s = requests.Session()
    r = s.get(url, stream=True, timeout=30)
    # Handle Google's virus-scan confirmation for larger files
    for key, val in r.cookies.items():
        if key.startswith("download_warning"):
            r = s.get(url + f"&confirm={val}", stream=True, timeout=30)
            break
    if r.status_code != 200:
        return False
    content = r.content
    # Sanity check — if Google returned an HTML error page, skip
    if content[:5] == b'<!DOC' or content[:6] == b'<html>':
        return False
    dest.write_bytes(content)
    return True

total = len(FILES)
ok = 0
for i, (rel_path, fid) in enumerate(FILES, 1):
    dest = OUT / rel_path
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        print(f"[{i}/{total}] skip  {rel_path}")
        ok += 1
        continue
    sys.stdout.write(f"[{i}/{total}] {rel_path} ... ")
    sys.stdout.flush()
    try:
        success = download_file(fid, dest)
        if success:
            print(f"ok ({dest.stat().st_size} B)")
            ok += 1
        else:
            print("FAILED (bad response)")
    except Exception as e:
        print(f"ERROR: {e}")

print(f"\nDone: {ok}/{total} files downloaded to {OUT}/")
