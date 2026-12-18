import Link from 'next/link'
import { Icon } from '@/components/icons'

export default function CertNotFound() {
  return (
    <div className="auth-page">
      <div className="auth-card stack center">
        <div className="result-ico bad">
          <Icon name="x" />
        </div>
        <h1 style={{ fontSize: 24 }}>Сертификат не найден</h1>
        <p className="muted">Сертификата с таким номером нет в реестре школы. Проверьте номер: он выглядит как ST-XXXX-XXXX, в нём латинские буквы и цифры.</p>
        <Link href="/cert" className="btn btn-accent btn-block">
          Проверить другой номер
        </Link>
      </div>
    </div>
  )
}
