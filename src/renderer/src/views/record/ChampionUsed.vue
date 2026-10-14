<template>
  <div class="champion-used">
    <div class="top-bar">
      <div>S2025</div>
      <div>单双</div>
      <div>灵活</div>
    </div>
    <div v-for="i in 5" :key="i + 'i'" class="champion-used-detail">
      <div class="score">
        <img src="https://ddragon.leagueoflegends.com/cdn/15.16.1/img/champion/Aatrox.png" />
        <div>
          <p>Aatrox</p>
          <p>战斗评分 180</p>
        </div>
      </div>
      <div class="kda">
        <p>3.15:1 KDA</p>
        <p>8.9 / 4.6 / 5.4</p>
      </div>
      <div class="session">
        <p>59%</p>
        <p>24场</p>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.champion-used {
  background-color: rgba(#1a1a1d, 1);
  font-size: 12px;
  color: rgba(#fff, 0.7);

  img {
    width: 30px;
    height: 30px;
    border-radius: 100%;
  }

  .champion-used-detail {
    display: flex;
    flex-direction: row;
    justify-content: space-between;
    background-color: rgba(#1e1e21, 1);
    padding: 10px;
    border-radius: 5px;
  }
  .champion-used-detail + .champion-used-detail {
    margin-top: 5px;
  }
  .top-bar {
    display: flex;
    flex-direction: row;
    justify-content: space-between;
    background-color: rgba(#1e1e21, 1);
    margin-bottom: 5px;
    & > div {
      flex: 1;
      text-align: center;
      padding: 10px;
    }
  }
  .score {
    display: flex;
    flex-direction: row;
    align-items: center;
  }
}
</style>
