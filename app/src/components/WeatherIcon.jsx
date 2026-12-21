import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSun, Snowflake, Sun, CloudOff } from 'lucide-react'

export default function WeatherIcon({ code, className }) {
  let Icon = CloudOff
  if (code === 0 || code === 1) Icon = Sun
  else if (code === 2) Icon = CloudSun
  else if (code === 3) Icon = Cloud
  else if ([45, 48].includes(code)) Icon = CloudFog
  else if (code >= 51 && code <= 57) Icon = CloudDrizzle
  else if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) Icon = CloudRain
  else if ([71, 73, 75, 77, 85, 86].includes(code)) Icon = Snowflake
  else if (code >= 95) Icon = CloudLightning
  return <Icon aria-hidden="true" className={className} strokeWidth={1.7} />
}
