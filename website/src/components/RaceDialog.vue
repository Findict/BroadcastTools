<script setup lang="ts">
import { reactive } from 'vue'
import type { Race } from '../../shared/league'
import type { SeasonView } from '../../shared/standings'
import { videoUrl } from '../../shared/video'
import { call } from '../api'
import { useLeague } from '../store'
import FlagSelect from './FlagSelect.vue'
import FormDialog from './FormDialog.vue'

const props = defineProps<{ view: SeasonView; race: Race | null }>()
const emit = defineEmits<{ close: [] }>()

const league = useLeague()

/** A new race is a week after the last one, with the same scoring. */
const last = props.view.races.at(-1)
const nextWeek = last?.startTime ? new Date(Date.parse(`${last.startTime.replace(' ', 'T')}Z`) + 7 * 86_400_000).toISOString().slice(0, 16) : ''

const form = reactive({
  title: props.race?.title ?? '',
  roundNumber: (props.race ? props.race.roundNumber : (last?.roundNumber ?? 0) + 1) as number | '' | null,
  flagCode: props.race?.flagCode ?? null,
  laps: (props.race?.laps ?? null) as number | '' | null,
  start: props.race ? (props.race.startTime?.slice(0, 16).replace(' ', 'T') ?? '') : nextWeek,
  scoringTableId: props.race ? props.race.scoringTableId : (last?.scoringTableId ?? null),
  video: props.race?.videoId ? videoUrl(props.race.videoId) : '',
})

const submit = () =>
  call(props.race ? 'PUT' : 'POST', props.race ? `/races/${props.race.id}` : '/races', {
    seasonId: props.view.season.id,
    title: form.title,
    roundNumber: form.roundNumber === '' ? null : form.roundNumber,
    flagCode: form.flagCode,
    laps: form.laps === '' ? null : form.laps,
    startTime: form.start ? `${form.start.replace('T', ' ')}:00` : null,
    scoringTableId: form.scoringTableId,
    video: form.video,
  })
</script>

<template>
  <FormDialog
    :title="race ? 'Edit race' : 'New race'"
    :submit="submit"
    :remove="race ? () => call('DELETE', `/races/${race!.id}`) : undefined"
    :remove-question="race && league.getResults(race.id).length > 0 ? 'Are you sure? The results and steward reports of this race are deleted too. This can\'t be undone.' : undefined"
    @close="emit('close')"
  >
    <div class="fields">
      <label class="field wide"><span>Title</span><input v-model="form.title" class="input" required maxlength="100" placeholder="Dutch Grand Prix" autocomplete="off" /></label>
      <FlagSelect v-model="form.flagCode" />
      <label class="field"><span>Start (Dutch time)</span><input v-model="form.start" class="input" type="datetime-local" /></label>
      <label class="field"><span>Round</span><input v-model.number="form.roundNumber" class="input" type="number" inputmode="numeric" min="0" max="999" /></label>
      <label class="field"><span>Laps</span><input v-model.number="form.laps" class="input" type="number" inputmode="numeric" min="1" max="9999" /></label>
      <label class="field wide">
        <span>Scoring table</span>
        <select v-model="form.scoringTableId" class="input">
          <option :value="null">No points</option>
          <option v-for="table in league.data.scoringTables" :key="table.id" :value="table.id">{{ table.name }}</option>
        </select>
      </label>
      <label class="field wide"><span>Video</span><input v-model="form.video" class="input" inputmode="url" maxlength="300" placeholder="Link to YouTube" autocomplete="off" /></label>
    </div>
  </FormDialog>
</template>
