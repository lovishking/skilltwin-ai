import React from 'react'
import { Link } from 'react-router-dom'
import { Video, ImageIcon, FileText } from 'lucide-react'
import { Empty, Badge, date } from './ui'
export function SourceRows({ items }) {
  return items.length ? (
    <div className="record-list">
      {items.map((s) => {
        const Icon =
          s.kind === 'Video' ? Video : s.kind === 'Image' ? ImageIcon : FileText
        return (
          <Link to={'/app/library/' + s._id} key={s._id}>
            <i
              className={
                'tile-icon ' + (s.kind === 'Video' ? 'violet' : 'mint')
              }
            >
              <Icon size={20} />
            </i>
            <div>
              <strong>{s.title}</strong>
              <small>
                {s.employee || s.kind} · {date(s.updatedAt)}
              </small>
            </div>
            <Badge>{s.status}</Badge>
          </Link>
        )
      })}
    </div>
  ) : (
    <Empty>No sources in this workspace yet.</Empty>
  )
}
