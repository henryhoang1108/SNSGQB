import CosmeticsScreen from "@/features/cosmetics/CosmeticsScreen";
import { StudentOnlyGame } from "@/features/game/StudentOnlyGame";
export default function Inventory() {
  return <StudentOnlyGame title="Túi đồ dành cho sinh viên" description="Vật phẩm trang trí được mua bằng xu sinh viên kiếm từ hoạt động học tập."><CosmeticsScreen shopping={false} /></StudentOnlyGame>;
}
