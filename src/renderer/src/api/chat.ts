import { LolChatFriend, LolChatMe } from '@renderer/types/lcu'
import { request } from '@renderer/utils'

/** 好友列表（含 availability，可统计在线人数） */
export const getFriends = async (): Promise<LolChatFriend[]> =>
  request({
    url: '/lol-chat/v1/friends',
    method: 'get'
  })

/** 自己的聊天状态 */
export const getChatMe = async (): Promise<LolChatMe> =>
  request({
    url: '/lol-chat/v1/me',
    method: 'get'
  })

/** 在线好友数：availability 不是 offline 就算在线 */
export const countOnlineFriends = (friends: LolChatFriend[]): number =>
  friends.filter((friend) => friend.availability && friend.availability !== 'offline').length
