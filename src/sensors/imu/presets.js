/* sensors/imu/presets.js — voorbeelden */
export const PRESETS={
  mems:{accNoise:0.02,gyroNoise:0.05,gyroBias:0.1,freq:100},        // MEMS-IMU zoals in een airbag- of ESP-module
  cheap:{accNoise:0.08,gyroNoise:0.3,gyroBias:0.5,freq:50},         // goedkope IMU (hobby, gsm-klasse)
  tactical:{accNoise:0.005,gyroNoise:0.005,gyroBias:0.002,freq:200} // industriële IMU (fibre-optic gyro)
};
export const SENSORKEYS=['accNoise','gyroNoise','gyroBias','freq'];
export const IMU_MOUNTS=['center','front','rear','roofM'];
