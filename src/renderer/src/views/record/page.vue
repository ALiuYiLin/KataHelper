<script lang="ts" setup>
import { useRecordStore } from '@renderer/store'

const recordStore = useRecordStore()
</script>

<template>
  <div class="page">
    <div>
      <input v-model="recordStore.page" type="text" />
      <button @click="recordStore.pagePre()">上一页</button>
      <button @click="recordStore.pageNext()">下一页</button>
      <select name="">
        <option value="">{{ recordStore.pageRange }}项</option>
      </select>
    </div>
    <div>
      <select name="">
        <option value="">所有模式</option>
      </select>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.page {
  padding: 20px;
  background-color: rgba(#1e1e21, 1);
  input {
    width: 40px;
  }

  input,
  select,
  option,
  button {
    height: 25px;
    padding: 0 10px;
  }
  & > div:nth-child(1) {
    display: flex;
    flex-direction: row;
    align-items: center;

    & > select {
      flex: 1;
    }
  }
  & > div:nth-child(2) > select {
    width: 100%;
  }
}
</style>
