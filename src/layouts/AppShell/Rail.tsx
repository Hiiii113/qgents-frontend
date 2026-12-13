import { NavLink } from 'react-router-dom'
import { PATHS } from '@/routes/paths'
import { Icon, type IconName } from '@/components/ui'

export type ShellMode = 'project' | 'team' | 'settings'

interface RailProps {
  mode: ShellMode
  teamId: string | null
  projectId: string | null
}

interface RailItem {
  key: string
  label: string
  icon: IconName
  to: string
  end?: boolean
}

export function Rail({ mode, teamId, projectId }: RailProps) {
  const projectItems: RailItem[] = projectId
    ? [
        { key: 'chat', label: '聊天', icon: 'chat', to: PATHS.projectChat(projectId), end: true },
        { key: 'agents', label: 'Agent', icon: 'agent', to: PATHS.projectAgents(projectId) },
        { key: 'memory', label: '记忆', icon: 'book', to: PATHS.projectMemory(projectId) },
        { key: 'skills', label: 'Skill', icon: 'skill', to: PATHS.projectSkills(projectId) },
        { key: 'repos', label: '代码', icon: 'repo', to: PATHS.projectCode(projectId) },
      ]
    : []

  const teamItems: RailItem[] = teamId
    ? [
        { key: 'home', label: '项目', icon: 'grid', to: PATHS.teamDetail(teamId), end: true },
        { key: 'members', label: '成员', icon: 'people', to: PATHS.teamSettings(teamId) },
        { key: 'github', label: 'GitHub', icon: 'branch', to: PATHS.githubIntegration(teamId) },
      ]
    : []

  const items = mode === 'project' ? projectItems : teamItems
  const settingsTo =
    mode === 'project' && projectId ? PATHS.projectSettings(projectId) : PATHS.SETTINGS

  return (
    <nav className="rail" aria-label="主导航">
      <div className="rail__group">
        {items.map((item) => (
          <NavLink key={item.key} className="rail__btn" to={item.to} end={item.end}>
            <Icon name={item.icon} size={20} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </div>

      <div className="rail__foot">
        <NavLink className="rail__btn" to={settingsTo}>
          <Icon name="gear" size={20} />
          <span>设置</span>
        </NavLink>
      </div>
    </nav>
  )
}
