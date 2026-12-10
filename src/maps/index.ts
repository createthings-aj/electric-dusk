import { signalWorks } from '../level'
import { lastTrainDepot } from './lastTrainDepot'
import { monsoonMarket } from './monsoonMarket'
import { broadcastPeak } from './broadcastPeak'

export const maps = [signalWorks, lastTrainDepot, monsoonMarket, broadcastPeak]
export const mapById = (id: string) => maps.find((m) => m.id === id) ?? signalWorks
