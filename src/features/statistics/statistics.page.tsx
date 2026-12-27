import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/kit/tabs";

import { Statistics } from "./ui/statistics";
import { YearReview } from "./ui/year-review";

const StatisticsPage = () => {
  return (
    <div className="w-full h-full">
      <Tabs defaultValue="progress" className="w-full gap-0">
        <div className="px-4 pt-4 md:px-6 md:pt-6">
          <TabsList>
            <TabsTrigger value="progress">Прогресс</TabsTrigger>
            <TabsTrigger value="year-review">Итоги года</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="progress" className="min-w-0">
          <Statistics />
        </TabsContent>
        <TabsContent value="year-review" className="min-w-0">
          <YearReview />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export const Component = StatisticsPage;
