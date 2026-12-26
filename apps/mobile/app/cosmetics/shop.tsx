import CosmeticsScreen from "@/features/cosmetics/CosmeticsScreen";
import { StudentOnlyGame } from "@/features/game/StudentOnlyGame";
export default function Shop() {
  return <StudentOnlyGame title="Cửa hàng dành cho sinh viên" description="Vật phẩm trang trí được mua bằng xu sinh viên kiếm từ hoạt động học tập."><CosmeticsScreen shopping /></StudentOnlyGame>;
}
